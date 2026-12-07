import { randomUUID } from 'crypto';
import {
    CATAPULT_MAX_HP,
    RECONNECT_GRACE_MS,
    ROOM_MAX_SIZE
} from '../constants.js';
import { GameMap } from '../map.js';
import type { Socket, SocketUser, boulder } from '../types.js';
import { Player } from '../entities/player.js';
import type { WeaponType } from '../combat/Weapon.js';
import * as roomCombat from './roomCombat.js';
import * as roomMovement from './roomMovement.js';
import { getDistance } from '../util.js';

export type Cost = { wood: number; iron: number };
export class Room {
    private name: string;
    private hostId: string;
    private roomId: string;
    private code: string;
    private players: Map<string, Player>;
    private boulders: boulder[] = [];
    private map: GameMap;
    private started: boolean;
    private finished: boolean;
    private timer: ReturnType<typeof setInterval> | null = null;
    private pendingRemovals = new Map<string, ReturnType<typeof setTimeout>>();

    constructor(name: string, hostId: string, code: string, socket: Socket) {
        this.name = name;
        this.hostId = hostId;
        this.roomId = randomUUID();
        this.code = code;
        this.players = new Map<string, Player>();
        this.map = new GameMap([1, 2, 3, 4]);
        this.started = false;
        this.finished = false;
        console.log(`Room created: ${name} [${this.code}]`);
        this.gameloop(socket);
    }

    private gameloop(socket: Socket) {
        this.timer = setInterval(() => {
            if (!this.active()) return;

            for (const player of this.players.values()) {
                player.castlecheck();
                player.respawn();
                player.checkAttackReady();
                player.getCastle().checkAttack();
                for (const catapult of player.getcatapults()) {
                    catapult.loop();
                }
            }
            this.bouldercheck();
            this.winnercheck(socket);
        }, 250);
    }

    private bouldercheck() {
        const now = Date.now();

        this.boulders = this.boulders.filter((boulder) => {
            if (now < boulder.impacttime) return true;

            for (const player of this.players.values()) {
                if (
                    player.isAlive() &&
                    getDistance(player.getPosition(), boulder.impactlocation) <=
                        3
                ) {
                    player.takeDamage(10);
                }
            }

            return false;
        });
    }

    private async registerwinner(winner: string) {
        const { query } = await import('../security/auth/db.js');
        const result = await query(
            `
		INSERT INTO completedgames
		(
			gameid,
			winner
		)
		VALUES
		(
			$1,
			$2
		)
		RETURNING
			gameid,
            winner
		`,
            [this.roomId, winner]
        );
        return result.rows[0];
    }
    private winnercheck(socket: Socket) {
        if (!this.active()) return;

        const remainingPlayers = Array.from(this.players.values()).filter(
            (player) => !player.isOutOfGame()
        );
        this.finished = remainingPlayers.length <= 1;
        const winner = remainingPlayers[0];
        if (this.hasFinished() && remainingPlayers.length === 1 && winner) {
            socket.nsp
                .to(this.roomId)
                .emit('game_end', { winnerid: winner.getUserId() });
            this.registerwinner(winner.getUsername());
        } else {
            for (const player of remainingPlayers) {
                if (!(
                    player.getCastle().isDestroyed() &&
                    player.getEquippedWeapon() == undefined
                ))
                    return;
            }
            this.finished = true;
            socket.nsp.to(this.roomId).emit('game_end', {});
        }
    }

    destroy(): void {
        if (this.timer !== null) {
            clearInterval(this.timer);
            this.timer = null;
        }
        for (const removal of this.pendingRemovals.values())
            clearTimeout(removal);
        this.pendingRemovals.clear();
    }

    getCode(): string {
        return this.code;
    }

    hasStarted(): boolean {
        return this.started;
    }

    hasFinished(): boolean {
        return this.finished;
    }

    active(): boolean {
        return this.hasStarted() && !this.hasFinished();
    }

    startgame(userId: string, socket: Socket) {
        if (!this.isHost(userId) || this.hasStarted()) return;

        const players = Array.from(this.players.values());

        if (players.length < 2) return;

        const playerSlots = players.map((player) => player.getSlot());

        const newMap = new GameMap(playerSlots);

        for (const player of players) {
            const slot = player.getSlot();
            const spawn = newMap.getSpawnPoint(slot);
            const castle = newMap.getCastle(slot);

            if (!spawn || !castle) {
                console.error(`Missing game setup for slot ${slot}`);
                return;
            }

            player.setGameSetup(spawn, castle);
        }

        this.map = newMap;
        this.started = true;

        socket.nsp.to(this.roomId).emit('gamestart', {
            roomId: this.roomId,
            players,
            map: this.map
        });
    }

    isHost(userId: string): boolean {
        return this.hostId == userId;
    }

    getRoomId(): string {
        return this.roomId;
    }

    getPlayerCount(): number {
        return this.players.size;
    }

    getName(): string {
        return this.name;
    }

    getRoomInfo(): {
        roomId: string;
        name: string;
        code: string;
        playerCount: number;
        maxPlayers: number;
        hostId: string;
        started: boolean;
    } {
        return {
            roomId: this.roomId,
            name: this.name,
            code: this.code,
            playerCount: this.getPlayerCount(),
            maxPlayers: ROOM_MAX_SIZE,
            hostId: this.hostId,
            started: this.started
        };
    }

    join(socket: Socket, user: SocketUser): string | null {
        const existingPlayer = this.getPlayerByUserId(user.id);
        if (existingPlayer) return this.reattach(socket, existingPlayer);

        if (this.hasStarted()) return (joinerror('Game has started'), null);

        if (this.getPlayerCount() >= ROOM_MAX_SIZE)
            return (joinerror('Room is full'), null);

        const slot = this.findAvailableSlot(ROOM_MAX_SIZE);
        if (slot === null) return (joinerror('No player slot available'), null);

        const spawn = this.map.getSpawnPoint(slot);
        const castle = this.map.getCastle(slot);
        if (!spawn || !castle) {
            console.error(`No spawn point found for slot ${slot}`);
            return (joinerror('No spawn point available'), null);
        }

        const player = new Player(
            socket,
            user,
            slot,
            spawn,
            castle,
            this.roomId
        );

        this.players.set(user.id, player);

        socket.join(this.roomId);
        socket.nsp.to(this.roomId).emit('room_update', {
            roomId: this.roomId,
            playerCount: this.getPlayerCount(),
            maxPlayers: ROOM_MAX_SIZE,
            hostId: this.hostId
        });
        socket.to(this.roomId).emit('player_joined', player);

        socket.emit('joined', this.joinedPayload(player));

        console.log(
            `Player ${player.getUsername()} joined ` +
                `${this.name} (${this.getPlayerCount()}/` +
                `${ROOM_MAX_SIZE})`
        );

        return this.roomId;

        function joinerror(error: string) {
            socket.emit('join_error', {
                message: error
            });
        }
    }

    private joinedPayload(player: Player) {
        return {
            roomId: this.roomId,
            player,
            map: this.map,
            players: Array.from(this.players.values()),
            room: this.getRoomInfo()
        };
    }

    private reattach(socket: Socket, player: Player): string {
        this.cancelRemoval(player.getUserId());

        const previousId = player.getConnectionId();
        if (previousId !== socket.id) {
            const previousSocket = socket.nsp.sockets.get(previousId);
            player.attachConnection(socket);
            previousSocket?.leave(this.roomId);
            previousSocket?.emit('session_replaced', { roomId: this.roomId });
            console.log(
                `Player ${player.getUsername()} reconnected to ${this.name}`
            );
        }

        socket.join(this.roomId);
        socket.emit('joined', this.joinedPayload(player));
        return this.roomId;
    }

    isConnection(userId: string, connectionId: string): boolean {
        return this.players.get(userId)?.getConnectionId() === connectionId;
    }

    getPlayerSocketId(userId: string): string | null {
        return this.players.get(userId)?.getSocketId() ?? null;
    }

    private findAvailableSlot(maxSize: number): number | null {
        const usedSlots = new Set(
            Array.from(this.players.values()).map((player) => player.getSlot())
        );

        for (let slot = 1; slot <= maxSize; slot++) {
            if (!usedSlots.has(slot)) return slot;
        }

        return null;
    }

    private getPlayerByUserId(userId: string): Player | null {
        const player = this.players.get(userId);

        if (player) {
            return player;
        }
        return null;
    }

    leave(socket: Socket, userId: string) {
        const player = this.getPlayerByUserId(userId);
        if (player?.getConnectionId() === socket.id)
            this.removePlayer(socket, player);
    }

    disconnect(socket: Socket, userId: string) {
        const player = this.getPlayerByUserId(userId);
        if (player?.getConnectionId() !== socket.id) return;

        this.cancelRemoval(userId);
        this.pendingRemovals.set(
            userId,
            setTimeout(() => {
                this.pendingRemovals.delete(userId);
                if (
                    this.players.get(userId) === player &&
                    player.getConnectionId() === socket.id
                )
                    this.removePlayer(socket, player);
            }, RECONNECT_GRACE_MS)
        );
    }

    private cancelRemoval(userId: string) {
        const removal = this.pendingRemovals.get(userId);
        if (removal === undefined) return;

        clearTimeout(removal);
        this.pendingRemovals.delete(userId);
    }

    private removePlayer(socket: Socket, player: Player) {
        this.cancelRemoval(player.getUserId());
        socket.to(this.roomId).emit('player_left', player);

        this.players.delete(player.getUserId());
        for (const catapult of player.getcatapults()) {
            catapult.takedamage(CATAPULT_MAX_HP);
        }
        if (this.isHost(player.getUserId()) && this.getPlayerCount() > 0) {
            const newhost = this.players.values().next().value?.getUserId();
            if (newhost) this.hostId = newhost;
        }
        socket.to(this.roomId).emit('room_update', {
            roomId: this.roomId,
            playerCount: this.getPlayerCount(),
            maxPlayers: ROOM_MAX_SIZE,
            hostId: this.hostId
        });
    }

    onMove(
        socket: Socket,
        user: SocketUser,
        { x, y }: { x: number; y: number },
        moving: boolean
    ) {
        const player = this.getPlayerByUserId(user.id);
        if (!player || !this.active()) return;

        return roomMovement.movePlayer(
            { map: this.map, players: this.players, roomId: this.roomId },
            socket,
            user,
            player,
            { x, y },
            moving
        );
    }

    craftWeapon(
        userId: string,
        weapon: WeaponType
    ): null | {
        weapon: WeaponType;
        inventory: { wood: number; iron: number };
    } {
        const weaponRecipes: Record<string, Cost> = {
            dagger: { wood: 15, iron: 15 },
            sword: { wood: 30, iron: 20 },
            spear: { wood: 30, iron: 20 },
            axe: { wood: 20, iron: 30 }
        };

        const player = this.getPlayerByUserId(userId);

        if (!player || !this.active()) {
            return null;
        }

        const cost = weaponRecipes[weapon];

        if (!cost) {
            return null;
        }

        return player.craftWeapon(cost, weapon);
    }
    equiparmor(userId: string): boolean {
        if (!this.active()) return false;

        return this.getPlayerByUserId(userId)?.equiparmor() ?? false;
    }

    payForCatapult(userId: string, targetUserId: string) {
        if (!this.active()) return null;

        const player = this.getPlayerByUserId(userId);
        const target = this.getPlayerByUserId(targetUserId);
        const otherPlayers = Array.from(this.players.values()).filter(
            (otherPlayer) =>
                otherPlayer.getUserId() !== userId &&
                otherPlayer.getUserId() !== target?.getUserId()
        );
        if (
            !target ||
            targetUserId === userId ||
            !target.isAlive() ||
            !player?.payForCatapult(target, otherPlayers, this.map)
        )
            return null;

        return player.getInventory();
    }

    upgradecastle(userId: string) {
        if (!this.active()) return null;
        if (this.getPlayerByUserId(userId)?.upgradecastle())
            return this.getPlayerByUserId(userId)?.getInventory();
        else return null;
    }

    handleAttack(
        user: SocketUser,
        data: { direction: unknown },
        socket: Socket
    ): boolean {
        const player = this.getPlayerByUserId(user.id);
        if (!player || !this.active()) return false;

        return roomCombat.handleRoomAttack(
            player,
            this.players,
            this.roomId,
            socket,
            data
        );
    }
    castleattack(user: SocketUser, socket: Socket) {
        const player = this.getPlayerByUserId(user.id);
        if (!this.active() || !player || !player.isAlive()) return false;

        const shot = player.castleattack();
        if (shot === null) return;

        socket.nsp.to(this.roomId).emit('castle_attack_started', {
            socketId: player.getSocketId(),
            start: shot.start,
            target: shot.target,
            durationMs: 1500
        });

        const newboulder: boulder = {
            impacttime: Date.now() + 1500,
            impactlocation: shot.target
        };
        this.boulders.push(newboulder);
    }
}
