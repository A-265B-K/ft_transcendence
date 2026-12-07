import { Container, Sprite, TilingSprite } from 'pixi.js';
import { Player, type InputState } from '../entities/Player';
import { Castle } from '../entities/Castle';
import { Trebuchet } from '../entities/trebuchet';
import { Camera } from '../systems/Camera';
import { GameMap } from '../world/GameMap';
import type { HarvestableTile } from '../world/tileResource';
import type { GameTextures } from '../assets/loadGameTextures';
import { isoX, isoY } from '../world/iso';
import type { JoinedPayload, Vec2 } from '../../types/game';
import { RemotePlayer } from '../entities/RemotePlayer';
import type { Socket } from 'socket.io-client';

import { Weapon } from '../entities/weapons/weapon';
import type { CastleAttackStarted } from '../../types/game';
import {
    FOOTSTEP_DISTANCE,
    FOOTSTEP_VOLUME,
    type AudioManager,
    type SoundPosition
} from '../systems/Audio';
import { Sound, type SoundName } from '../assets/loadSounds';

const TREBUCHET_SHOT_DURATION_MS = 600;

export class GameScene {
    readonly world: Container;
    readonly map: GameMap;
    readonly player: Player;
    readonly castle: Castle;
    readonly castles = new Map<number, Castle>();
    private readonly trebuchets = new Map<string, Trebuchet>();
    readonly camera: Camera;
    readonly joinedData: JoinedPayload;
    readonly remotePlayers = new Map<string, RemotePlayer>();
    readonly textures: GameTextures;
    readonly socket: Socket;
    private readonly forestBackground: TilingSprite;
    private wasmoving = false;
    private readonly audio: AudioManager;
    private readonly footstepProgress = new Map<string, number>();

    private readonly boulders: {
        sprite: Sprite;
        shot: Pick<CastleAttackStarted, 'start' | 'target' | 'durationMs'>;
        elapsedMs: number;
    }[] = [];

    constructor(
        textures: GameTextures,
        joinedData: JoinedPayload,
        socket: Socket,
        audio: AudioManager
    ) {
        this.socket = socket;
        this.audio = audio;
        this.textures = textures;
        this.configureweapontextures();
        this.joinedData = joinedData;

        this.world = new Container();
        this.world.sortableChildren = true;

        this.forestBackground = new TilingSprite({
            texture: textures.forestBackground,
            width: 1,
            height: 1
        });
        this.forestBackground.zIndex = -1;
        this.world.addChild(this.forestBackground);

        this.map = new GameMap(
            textures.grass,
            textures.wood,
            textures.iron,
            joinedData.map
        );

        this.world.addChild(this.map.container);
        for (const { type, x, y } of joinedData.map.obstacles) {
            if (type !== 'rock' && type !== 'tree') continue;

            const sprite = new Sprite(textures[type]);

            sprite.anchor.set(0.5, type === 'rock' ? 0.87 : 0.79);
            sprite.scale.set(
                (type === 'rock' ? 160 : 128) / sprite.texture.width
            );
            sprite.position.set(isoX(x, y), isoY(x, y));
            sprite.zIndex = x + y + 1;

            this.world.addChild(sprite);
        }

        this.player = new Player(
            {
                playerDown1: textures.playerDown1,
                playerDown2: textures.playerDown2,

                playerUp1: textures.playerUp1,
                playerUp2: textures.playerUp2,

                playerLeft1: textures.playerLeft1,
                playerLeft2: textures.playerLeft2,

                playerRight1: textures.playerRight1,
                playerRight2: textures.playerRight2,

                playerStand: textures.playerStand,
                playerGhost: textures.playerGhost
            },
            this.map.width,
            this.map.height,
            joinedData.player.username
        );

        this.player.placeAt(joinedData.player.x, joinedData.player.y);
        this.player.equipWeapon(joinedData.player.equippedWeapon);
        this.world.addChild(this.player.container);

        this.createRemotePlayers();

        this.castle = this.createCastles();

        this.camera = new Camera(this.world, this.map.width, this.map.height);
    }

    RemotePlayerattack(
        socketId: string,
        direction: 'up' | 'down' | 'left' | 'right'
    ): void {
        const remote = this.remotePlayers.get(socketId);
        remote?.attackanimation(direction);
    }

    hitLocalPlayer(): void {
        this.player.hitanimation();
        void this.playSoundAt(Sound.swordHit, {
            x: this.player.gridX,
            y: this.player.gridY
        });
    }

    hitRemotePlayer(socketId: string): void {
        const remote = this.remotePlayers.get(socketId);
        if (!remote) return;

        remote.hitanimation();
        void this.playSoundAt(Sound.swordHit, {
            x: remote.gridX,
            y: remote.gridY
        });
    }
    private createRemotePlayers() {
        for (const player of this.joinedData.players) {
            if (player.socketId === this.joinedData.player.socketId) {
                continue;
            }

            this.addRemotePlayer(player);
        }
    }

    private createCastles(): Castle {
        let ownCastle: Castle | undefined;

        for (const zone of this.joinedData.map.castleZones) {
            const player = this.joinedData.players.find(
                (p) => p.slot === zone.playerSlot
            );

            if (!player) {
                continue;
            }

            const castle = this.createCastle();

            castle.placeAt(zone.x, zone.y);

            /*
             * The backend provides the
             * authoritative castle level.
             *
             * The frontend only displays it.
             */
            castle.setLevel(player.inventory.castleLevel);
            castle.setHealth(player.castleHp ?? 100);

            this.map.clearTile(castle.gridX, castle.gridY);

            this.castles.set(zone.playerSlot, castle);

            this.world.addChild(castle.container);

            if (zone.playerSlot === this.joinedData.player.slot) {
                ownCastle = castle;
            }
        }

        if (!ownCastle) {
            throw new Error('Own castle was not found');
        }

        return ownCastle;
    }

    private createCastle() {
        return new Castle(
            {
                castle1: this.textures.castle1,
                castle2: this.textures.castle2,
                castle3: this.textures.castle3,
                castle4: this.textures.castle4,
                destroyedCastle: this.textures.destroyedCastle
            },
            this.map.width,
            this.map.height
        );
    }

    addRemotePlayer(player: JoinedPayload['players'][number]) {
        if (player.socketId === this.joinedData.player.socketId) {
            return;
        }

        if (this.remotePlayers.has(player.socketId)) {
            return;
        }

        const remote = new RemotePlayer(
            {
                playerDown1: this.textures.playerDown1,
                playerDown2: this.textures.playerDown2,

                playerUp1: this.textures.playerUp1,
                playerUp2: this.textures.playerUp2,

                playerLeft1: this.textures.playerLeft1,
                playerLeft2: this.textures.playerLeft2,

                playerRight1: this.textures.playerRight1,
                playerRight2: this.textures.playerRight2,

                playerStand: this.textures.playerStand
            },
            player.username
        );

        remote.placeAt(player.x, player.y);

        this.remotePlayers.set(player.socketId, remote);
        if (player.equippedWeapon) remote.equipWeapon(player.equippedWeapon);

        this.world.addChild(remote.container);
    }

    addRemoteCastle(player: JoinedPayload['players'][number]) {
        if (this.castles.has(player.slot)) {
            return;
        }

        const zone = this.joinedData.map.castleZones.find(
            (zone) => zone.playerSlot === player.slot
        );

        if (!zone) return;

        const castle = this.createCastle();

        castle.placeAt(zone.x, zone.y);

        /*
         * The backend provides the
         * authoritative castle level.
         */
        castle.setLevel(player.inventory.castleLevel);
        castle.setHealth(player.castleHp ?? 100);

        this.map.clearTile(castle.gridX, castle.gridY);

        this.castles.set(player.slot, castle);

        this.world.addChild(castle.container);
    }

    removeRemoteCastle(player: JoinedPayload['players'][number]) {
        const castle = this.castles.get(player.slot);

        if (!castle) return;

        this.world.removeChild(castle.container);

        castle.container.destroy({
            children: true
        });

        this.castles.delete(player.slot);
    }

    removeRemotePlayer(player: JoinedPayload['players'][number]) {
        const remote = this.remotePlayers.get(player.socketId);

        if (!remote) return;

        this.world.removeChild(remote.container);
        remote.container.destroy({ children: true });

        this.remotePlayers.delete(player.socketId);
        this.footstepProgress.delete(player.socketId);
    }

    private playSoundAt(
        name: SoundName,
        position: SoundPosition,
        volume = 1
    ): Promise<void> {
        return this.audio.playAt(
            name,
            position,
            { x: this.player.gridX, y: this.player.gridY },
            { volume }
        );
    }

    private trackFootsteps(
        key: string,
        distance: number,
        position: SoundPosition
    ): void {
        const walked =
            (this.footstepProgress.get(key) ?? FOOTSTEP_DISTANCE) +
            Math.min(distance, FOOTSTEP_DISTANCE);

        if (walked >= FOOTSTEP_DISTANCE) {
            this.playSoundAt(Sound.footstep, position, FOOTSTEP_VOLUME);
            this.footstepProgress.set(key, walked - FOOTSTEP_DISTANCE);
        } else {
            this.footstepProgress.set(key, walked);
        }
    }

    update(
        inputState: InputState,
        screenWidth: number,
        screenHeight: number,
        deltaSeconds: number
    ) {
        const oldX = this.player.gridX;
        const oldY = this.player.gridY;

        /*
         * Local movement prediction.
         *
         * The backend remains authoritative
         * and can correct the position.
         */
        this.player.update(inputState, deltaSeconds);

        const movedDistance = Math.hypot(
            this.player.gridX - oldX,
            this.player.gridY - oldY
        );

        if (!this.player.isSpectating && movedDistance > 0.05) {
            if (this.player.container.visible) {
                this.trackFootsteps(
                    this.joinedData.player.socketId,
                    movedDistance,
                    {
                        x: this.player.gridX,
                        y: this.player.gridY
                    }
                );
            }
            this.socket.emit('player_move', {
                x: this.player.gridX,
                y: this.player.gridY,
                moving: true
            });
            this.wasmoving = true;
        } else if (!this.player.isSpectating && this.wasmoving == true) {
            this.footstepProgress.delete(this.joinedData.player.socketId);
            this.socket.emit('player_move', {
                x: this.player.gridX,
                y: this.player.gridY,
                moving: false
            });
            this.wasmoving = false;
        }

        /*
         * Camera is client-side.
         */
        this.camera.update(
            this.player,
            screenWidth,
            screenHeight,
            deltaSeconds
        );

        this.forestBackground.position.set(-this.camera.x, -this.camera.y);
        this.forestBackground.width = screenWidth;
        this.forestBackground.height = screenHeight;
        this.forestBackground.tilePosition.set(this.camera.x, this.camera.y);

        /*
         * Visible map rendering is
         * client-side.
         */
        this.map.update(
            screenWidth,
            screenHeight,
            this.camera.x,
            this.camera.y
        );
        for (const [trebuchetId, trebuchet] of this.trebuchets) {
            if (trebuchet.update(deltaSeconds))
                this.deleteTrebuchet(trebuchetId);
        }
        this.updateBoulders(deltaSeconds);
    }

    getCastlePointer() {
        const playerScreenX = isoX(this.player.gridX, this.player.gridY);

        const playerScreenY = isoY(this.player.gridX, this.player.gridY);

        const castleScreenX = isoX(this.castle.gridX, this.castle.gridY);

        const castleScreenY = isoY(this.castle.gridX, this.castle.gridY);

        const dx = castleScreenX - playerScreenX;

        const dy = castleScreenY - playerScreenY;

        const distance = Math.hypot(
            this.castle.gridX - this.player.gridX,
            this.castle.gridY - this.player.gridY
        );

        const rotation = Math.atan2(dy, dx);

        const bearingDegrees = (rotation * 180) / Math.PI;

        const normalizedBearing = (bearingDegrees + 360) % 360;

        return {
            rotation,
            distance,
            visible: distance >= 0.1,
            bearingDegrees: normalizedBearing,
            direction: this.getCompassDirection(normalizedBearing)
        };
    }

    private getCompassDirection(degrees: number) {
        const directions = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];

        const index = Math.round(degrees / 45) % directions.length;

        return directions[index];
    }

    spawnTrebuchet(trebuchetId: string, position: Vec2) {
        if (this.trebuchets.has(trebuchetId)) return;

        const trebuchet = new Trebuchet(
            trebuchetId,
            this.textures.trebuchet,
            position
        );
        this.trebuchets.set(trebuchet.id, trebuchet);
        trebuchet.spawn(this.world);
    }

    updateTrebuchet(trebuchetId: string, position: Vec2) {
        this.trebuchets.get(trebuchetId)?.setTargetPosition(position);
    }

    fireTrebuchet(
        trebuchetId: string,
        direction: 'up' | 'down' | 'left' | 'right'
    ) {
        const trebuchet = this.trebuchets.get(trebuchetId);
        if (!trebuchet) return;

        trebuchet.fire(direction);
        void this.playSoundAt(Sound.trebuchetFire, trebuchet.position).then(
            () => this.playSoundAt(Sound.trebuchetPullback, trebuchet.position)
        );
    }

    breakTrebuchet(trebuchetId: string) {
        const trebuchet = this.trebuchets.get(trebuchetId);
        if (!trebuchet) return;

        trebuchet.break();
        this.playSoundAt(Sound.trebuchetDeath, trebuchet.position);
    }

    updateTrebuchetHealth(
        trebuchetId: string,
        health: number,
        maxHealth: number
    ) {
        const trebuchet = this.trebuchets.get(trebuchetId);
        if (!trebuchet) return;

        trebuchet.setHealth(health, maxHealth);
        void this.playSoundAt(Sound.swordHit, trebuchet.position);
    }

    private deleteTrebuchet(trebuchetId: string) {
        const trebuchet = this.trebuchets.get(trebuchetId);
        if (trebuchet) {
            this.world.removeChild(trebuchet.sprite);
            this.world.removeChild(trebuchet.healthBar);
            trebuchet.sprite.destroy();
            trebuchet.healthBar.destroy();
            this.trebuchets.delete(trebuchetId);
        }
    }

    updateRemoteCastle(socketId: string, level: number) {
        const player = this.joinedData.players.find(
            (p) => p.socketId === socketId
        );

        if (!player) return;

        const castle = this.castles.get(player.slot);

        if (!castle) return;

        /*
         * The backend tells us the
         * new authoritative level.
         *
         * The frontend only changes
         * the visual representation.
         */
        castle.setLevel(level);
    }

    updateCastleHealth(playerSlot: number, health: number, level: number) {
        const castle = this.castles.get(playerSlot);
        if (!castle) return;

        setTimeout(() => {
            if (level < castle.level) {
                void this.playSoundAt(Sound.buildingDeath, {
                    x: castle.gridX,
                    y: castle.gridY
                });
            }

            castle.setLevel(level);
            castle.setHealth(health);
        }, TREBUCHET_SHOT_DURATION_MS);
    }

    updateRemotePlayer(
        socketId: string,
        x: number,
        y: number,
        moving: boolean
    ) {
        const remote = this.remotePlayers.get(socketId);

        if (!remote) return;

        if (moving) {
            const distance = Math.hypot(x - remote.gridX, y - remote.gridY);
            this.trackFootsteps(socketId, distance, { x, y });
        } else {
            this.footstepProgress.delete(socketId);
        }

        /*
         * The backend provides the
         * authoritative remote position.
         */
        remote.updatePosition(x, y, moving);
    }

    correctLocalPlayer(x: number, y: number) {
        this.player.placeAt(x, y);
    }

    collectResource(x: number, y: number, type: HarvestableTile) {
        this.map.clearTile(Math.floor(x), Math.floor(y));
        this.playSoundAt(
            type === 'wood' ? Sound.gatherWood : Sound.gatherIron,
            { x, y }
        );
    }

    syncInventory(wood: number, iron: number) {
        this.player.inventory.set('wood', wood);
        this.player.inventory.set('iron', iron);
    }

    spawnResourceTile(x: number, y: number, type: HarvestableTile) {
        this.map.setResourceTile(Math.floor(x), Math.floor(y), type);
    }

    isPlayerNearCastle(range: number): boolean {
        const dx = this.player.gridX - this.castle.gridX;
        const dy = this.player.gridY - this.castle.gridY;

        return Math.hypot(dx, dy) <= range;
    }

    configureweapontextures(): void {
        Weapon.configureWeaponTextures({
            sword: [
                this.textures.sword1,
                this.textures.sword2,
                this.textures.sword3,
                this.textures.sword4
            ],
            axe: [
                this.textures.axe1,
                this.textures.axe2,
                this.textures.axe3,
                this.textures.axe4
            ],
            dagger: [
                this.textures.dagger1,
                this.textures.dagger2,
                this.textures.dagger3,
                this.textures.dagger4
            ],
            spear: [
                this.textures.spear1,
                this.textures.spear2,
                this.textures.spear3,
                this.textures.spear4
            ]
        });
    }
    requestattack(): void {
        this.socket.emit(
            'player_attack',
            { direction: this.player.direction },
            (response: { ok: boolean }) => {
                if (response.ok) {
                    this.player.attackanimation();
                }
            }
        );
    }

    castleranged(): void {
        this.socket.emit('castleattack');
    }

    setPlayerDead(): void {
        this.player.setSpectator();
        void this.playSoundAt(Sound.playerDeath, {
            x: this.player.gridX,
            y: this.player.gridY
        });
    }

    killRemotePlayer(player: JoinedPayload['players'][number]) {
        const remote = this.remotePlayers.get(player.socketId);
        if (remote) {
            void this.playSoundAt(Sound.playerDeath, {
                x: remote.gridX,
                y: remote.gridY
            });
        }

        this.removeRemotePlayer(player);
    }

    respawnLocalPlayer(x: number, y: number): void {
        this.player.placeAt(x, y);
        this.player.setAlive();
    }

    launchboulder(shot: CastleAttackStarted) {
        this.launchProjectile(shot);
    }

    launchTrebuchetShot(
        shot: Pick<CastleAttackStarted, 'start' | 'target' | 'durationMs'>
    ) {
        this.launchProjectile(shot);
    }

    private launchProjectile(
        shot: Pick<CastleAttackStarted, 'start' | 'target' | 'durationMs'>
    ) {
        if (shot.durationMs <= 0) return;

        const sprite = new Sprite(this.textures.boulder);

        sprite.anchor.set(0.5, 1);
        sprite.width = 40;
        sprite.height = 40;
        sprite.zIndex = Number.MAX_SAFE_INTEGER;

        sprite.position.set(
            isoX(shot.start.x, shot.start.y),
            isoY(shot.start.x, shot.start.y) - 90
        );

        this.world.addChild(sprite);
        this.boulders.push({ sprite, shot, elapsedMs: 0 });
    }
    private updateBoulders(deltaSeconds: number): void {
        for (let i = this.boulders.length - 1; i >= 0; i--) {
            const boulder = this.boulders[i];
            if (!boulder) continue;

            const { sprite, shot } = boulder;

            boulder.elapsedMs += deltaSeconds * 1000;

            const t = Math.min(boulder.elapsedMs / shot.durationMs, 1);
            const x = shot.start.x + (shot.target.x - shot.start.x) * t;
            const y = shot.start.y + (shot.target.y - shot.start.y) * t;
            const launchHeight = 90 * (1 - t);
            const arcHeight = 4 * 160 * t * (1 - t);

            sprite.position.set(
                isoX(x, y),
                isoY(x, y) - launchHeight - arcHeight
            );

            if (t >= 1) {
                this.playSoundAt(Sound.trebuchetImpact, shot.target);
                this.world.removeChild(sprite);
                sprite.destroy();
                this.boulders.splice(i, 1);
            }
        }
    }

    clearBoulders(): void {
        for (const { sprite } of this.boulders) {
            this.world.removeChild(sprite);
            sprite.destroy();
        }

        this.boulders.length = 0;
    }
}
