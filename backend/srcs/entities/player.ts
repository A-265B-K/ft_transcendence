import {
    PLAYER_MAX_HP,
    PLAYER_DEFAULT_IRON,
    PLAYER_DEFAULT_WOOD,
    PLAYER_DEFAULT_CASTLE_LEVEL,
    PLAYER_RESPAWN_DELAY,
    MOVE_TOLERANCE_SECONDS,
    PLAYER_MAX_SPEED,
    MOVE_MAX_ELAPSED_SECONDS,
    CASTLE_HEAL_RADIUS,
    CATAPULT_COST,
    CATAPULT_MAX_HP
} from '../constants.js';
import type { Cost } from '../room/room.js';
import type { Socket, SocketUser, Spawn, Vec2 } from '../types.js';
import { getDistance } from '../util.js';
import { type GameMap, type Resource } from '../map.js';
import type { Castle } from './castle.js';

import { getattackstats, type WeaponType } from '../combat/Weapon.js';
import { Catapult } from './catapult.js';

export type { WeaponType } from '../combat/Weapon.js';

export class Player {
    private readonly userId: string;
    private readonly socketId: string;
    private connectionId: string;
    private readonly namespace: Socket['nsp'];
    private readonly roomId: string;
    private readonly username: string;
    private readonly slot: number;
    private catapults: Catapult[] = [];
    private hp: number;
    private alive: boolean;
    private x: number;
    private y: number;
    private spawn: Vec2;
    private respawnAt: number | null = null;

    private inventory: {
        iron: number;
        wood: number;
    };
    private castle: Castle;

    private lastMoveAt: number;
    private equippedWeapon: WeaponType | undefined;
    private nextAttack: number;
    private attackReady = false;

    private armor = false;
    private armorexpiry = 0;

    constructor(
        socket: Socket,
        user: SocketUser,
        slot: number,
        spawn: Spawn,
        castle: Castle,
        roomId: string
    ) {
        this.userId = user.id;
        this.socketId = socket.id;
        this.connectionId = socket.id;
        this.namespace = socket.nsp;
        this.roomId = roomId;
        this.username = user.username;

        this.slot = slot;
        this.castle = this.configureCastle(castle);
        this.hp = PLAYER_MAX_HP;
        this.alive = true;

        this.spawn = spawn.pos;
        this.x = this.spawn.x;
        this.y = this.spawn.y;

        this.inventory = {
            iron: PLAYER_DEFAULT_IRON,
            wood: PLAYER_DEFAULT_WOOD
        };

        this.lastMoveAt = Date.now();
        this.nextAttack = 0;
    }

    getUserId(): string {
        return this.userId;
    }

    getSocketId(): string {
        return this.socketId;
    }

    getConnectionId(): string {
        return this.connectionId;
    }

    attachConnection(socket: Socket): void {
        this.connectionId = socket.id;
    }

    getUsername(): string {
        return this.username;
    }

    getSlot(): number {
        return this.slot;
    }

    getHp(): number {
        return this.hp;
    }

    getcatapults() {
        return this.catapults;
    }
    getPosition(): { x: number; y: number } {
        return {
            x: this.x,
            y: this.y
        };
    }

    checkarmor() {
        const armorvalue =
            this.alive && this.armor && Date.now() < this.armorexpiry;
        if (this.armor !== armorvalue) {
            this.armor = armorvalue;
            this.armorexpiry = 0;
            this.namespace.to(this.connectionId).emit('armor', {
                armor: armorvalue
            });
        }
        return armorvalue;
    }

    equiparmor() {
        if (
            !this.alive ||
            this.castle.isDestroyed() ||
            !this.isnearcastle() ||
            !this.castle.canAddarmor()
        ) {
            return false;
        }

        this.armorexpiry = Date.now() + 20 * 1000;
        this.armor = true;
        this.namespace.to(this.connectionId).emit('armor', { armor: true });
        return true;
    }

    getInventory() {
        return { ...this.inventory, castleLevel: this.castle.getlevel() };
    }

    toJSON() {
        return {
            userId: this.userId,
            socketId: this.socketId,
            username: this.username,
            slot: this.slot,
            hp: this.hp,
            castleHp: this.castle.gethealth(),
            isDead: !this.alive,
            x: this.x,
            y: this.y,
            inventory: this.getInventory(),
            lastMoveAt: this.lastMoveAt,
            equippedWeapon: this.equippedWeapon ?? null,
            nextAttack: this.nextAttack
        };
    }

    getEquippedWeapon(): WeaponType | undefined {
        return this.equippedWeapon;
    }

    attackNow(weapon: WeaponType): void {
        this.nextAttack =
            Date.now() + (getattackstats(weapon)?.cooldown ?? 0) * 1000;
    }

    checkAttackReady(): void {
        const ready = this.canattack();
        if (ready === this.attackReady) return;

        this.attackReady = ready;
        this.namespace.to(this.connectionId).emit('can_attack', { ready });
    }

    canattack(): boolean {
        return (
            this.alive &&
            this.equippedWeapon !== undefined &&
            Date.now() >= this.nextAttack
        );
    }

    setPosition(x: number, y: number): void {
        this.x = x;
        this.y = y;
        this.lastMoveAt = Date.now();
        if (
            getDistance(this.getPosition(), this.castle.getposition()) >=
            CASTLE_HEAL_RADIUS
        )
            this.castle.resetHealingCooldown();
    }

    private setHp(hp: number): boolean {
        const previousHp = this.hp;
        const newHp = Math.min(PLAYER_MAX_HP, Math.max(0, hp));
        if (newHp === previousHp) return false;

        this.hp = newHp;
        this.alive = this.hp > 0;
        if (!this.alive) {
            this.respawnAt = Date.now() + PLAYER_RESPAWN_DELAY;
            this.checkarmor();
        }
        this.namespace.to(this.roomId).emit('player_hp', {
            socketId: this.socketId,
            hp: this.hp,
            reason: this.hp > previousHp ? 'heal' : 'damage'
        });
        return true;
    }

    isnearcastle(): boolean {
        return (
            getDistance(this.getPosition(), this.castle.getposition()) <=
            CASTLE_HEAL_RADIUS
        );
    }

    castlecheck() {
        this.checkarmor();
        if (!this.alive) return;
        if (this.castle.canHeal(this)) this.castle.castleheal(this);
    }
    heal(healamount: number): boolean {
        if (this.alive && healamount > 0 && this.hp < PLAYER_MAX_HP) {
            return this.setHp(this.hp + healamount);
        }
        return false;
    }

    addResources(resource: Resource): void {
        if (resource) {
            if (resource.type === 'wood') {
                this.inventory.wood += resource.amount;
            } else if (resource.type === 'iron') {
                this.inventory.iron += resource.amount;
            }
        }
    }

    isMovingTooFast(pos: Vec2): boolean {
        const now = Date.now();
        const elapsedSeconds = Math.min(
            (now - this.lastMoveAt) / 1000,
            MOVE_MAX_ELAPSED_SECONDS
        );

        this.lastMoveAt = now;

        const maxDistance =
            PLAYER_MAX_SPEED * (elapsedSeconds + MOVE_TOLERANCE_SECONDS);

        return getDistance({ x: this.x, y: this.y }, pos) > maxDistance;
    }

    isAlive(): boolean {
        return this.alive;
    }

    isOutOfGame(): boolean {
        return !this.alive && this.castle.isDestroyed();
    }

    respawn(now = Date.now()): boolean {
        if (
            this.alive ||
            this.respawnAt === null ||
            now < this.respawnAt ||
            this.castle.isDestroyed()
        ) {
            return false;
        }
        const castlelvl = this.castle.getlevel();
        if (castlelvl > 1) this.castle.setlevel(castlelvl - 1);
        this.hp = PLAYER_MAX_HP;
        this.alive = true;
        this.x = this.spawn.x;
        this.y = this.spawn.y;
        this.equippedWeapon = undefined;
        this.lastMoveAt = now;
        this.respawnAt = null;
        this.inventory.iron = 0;
        this.inventory.wood = 0;
        this.namespace.to(this.roomId).emit('player_respawned', {
            player: this
        });
        this.namespace.to(this.connectionId).emit('inventory_updated', {
            playerId: this.userId,
            inventory: this.getInventory()
        });
        return true;
    }

    takeDamage(damage: number): void {
        if (!this.alive) return;

        if (this.checkarmor()) damage = (damage / 100) * 80;

        this.setHp(this.hp - damage);
        if (!this.alive) {
            this.namespace.to(this.roomId).emit('player_died', {
                player: this
            });
            for (const catapult of this.catapults)
                catapult.takedamage(CATAPULT_MAX_HP);
        }
    }

    private pay(cost: Cost): boolean {
        if (!this.canPay(cost)) return false;

        this.inventory.wood -= cost.wood;
        this.inventory.iron -= cost.iron;
        return true;
    }

    private canPay(cost: Cost): boolean {
        return (
            this.inventory.wood >= cost.wood && this.inventory.iron >= cost.iron
        );
    }

    craftWeapon(cost: Cost, weapon: WeaponType) {
        if (
            !this.alive ||
            this.castle.isDestroyed() ||
            getDistance(this.getPosition(), this.castle.getposition()) > 7
        )
            return null;
        if (!this.pay(cost)) return null;

        this.equippedWeapon = weapon;
        return {
            weapon,
            inventory: { wood: this.inventory.wood, iron: this.inventory.iron }
        };
    }
    payForCatapult(
        target: Player,
        othertargets: Player[],
        map: GameMap
    ): boolean {
        if (
            !this.alive ||
            this.castle.isDestroyed() ||
            !this.canPay(CATAPULT_COST)
        )
            return false;

        const newCatapult = new Catapult(
            this.castle,
            this.namespace,
            this.roomId,
            (catapultId) => {
                this.catapults = this.catapults.filter(
                    (catapult) => catapult.id !== catapultId
                );
            },
            map,
            othertargets,
            target.castle
        );
        if (!newCatapult.canSpawn()) return false;

        this.pay(CATAPULT_COST);
        this.catapults.push(newCatapult);
        newCatapult.spawn();
        return true;
    }

    upgradecastle(): boolean {
        if (
            !this.alive ||
            this.castle.isDestroyed() ||
            getDistance(this.getPosition(), this.castle.getposition()) > 7 ||
            this.castle.getlevel() >= 4
        )
            return false;
        const cost = this.castle.getupgradecost(this.castle.getlevel() + 1);
        if (!this.pay(cost)) return false;

        return this.castle.upgrade();
    }
    castleattack() {
        return this.castle.castleattack(this);
    }

    private configureCastle(castle: Castle): Castle {
        castle.setlevel(PLAYER_DEFAULT_CASTLE_LEVEL);
        castle.setOwner(this.namespace, this.roomId, this.socketId);
        return castle;
    }

    setGameSetup(spawn: Spawn, castle: Castle): void {
        this.castle = this.configureCastle(castle);
        this.spawn = spawn.pos;
        this.x = this.spawn.x;
        this.y = this.spawn.y;
        this.hp = PLAYER_MAX_HP;
        this.alive = true;
        this.respawnAt = null;
        this.lastMoveAt = Date.now();
    }

    getCastle(): Castle {
        return this.castle;
    }
}
