import { AnimatedSprite, Texture, Container, Text, TextStyle } from 'pixi.js';
import { isoX, isoY } from '../world/iso';
import { Inventory } from './Inventory';
import { Weapon, type WeaponType } from './weapons/weapon';
import { Sword } from './weapons/sword';
import { dagger } from './weapons/dagger';
import { axe } from './weapons/axe';
import { spear } from './weapons/spear';

export type InputState = {
    up: boolean;
    down: boolean;
    left: boolean;
    right: boolean;
};

export type PlayerTextures = {
    playerDown1: Texture;
    playerDown2: Texture;
    playerUp1: Texture;
    playerUp2: Texture;
    playerLeft1: Texture;
    playerLeft2: Texture;
    playerRight1: Texture;
    playerRight2: Texture;
    playerStand: Texture;
    playerGhost: Texture;
};

type Direction = 'up' | 'down' | 'left' | 'right';

export class Player {
    readonly container = new Container();
    sprite: AnimatedSprite;

    readonly nameLabel: Text;

    readonly inventory = new Inventory();
    gridX = 0;
    gridY = 0;

    speed = 10;
    direction: Direction = 'down';
    private readonly textures: PlayerTextures;
    private readonly mapWidth: number;
    private readonly mapHeight: number;
    weapon?: Weapon;
    private hittimer = 0;
    private Armor = false;
    private spectating = false;

    constructor(
        textures: PlayerTextures,
        mapWidth: number,
        mapHeight: number,
        playerName: string
    ) {
        this.textures = textures;
        this.mapWidth = mapWidth;
        this.mapHeight = mapHeight;

        this.sprite = new AnimatedSprite([
            textures.playerDown1,
            textures.playerDown2
        ]);

        this.sprite.onFrameChange = (frame: number) => {
            this.weapon?.updateweaponpos(frame, this.direction);
        };

        this.sprite.anchor.set(0.5, 1);
        this.container.scale.set(0.5);
        this.container.sortableChildren = true;
        this.sprite.zIndex = 0;
        this.container.addChild(this.sprite);

        this.nameLabel = new Text({
            text: playerName,
            style: new TextStyle({
                fontFamily: 'Arial',
                fontSize: 24,
                fill: '#ffffff',
                fontWeight: 'bold',
                stroke: {
                    color: '#000000',
                    width: 4
                }
            })
        });

        this.nameLabel.anchor.set(0.5, 1);
        this.nameLabel.y = -this.sprite.height - 8;
        this.nameLabel.zIndex = 10;

        this.container.addChild(this.nameLabel);

        this.sprite.animationSpeed = 0.12;
        this.sprite.loop = true;
        this.sprite.stop();

        this.sprite.texture = textures.playerStand;
    }

    placeAt(gridX: number, gridY: number) {
        this.gridX = gridX;
        this.gridY = gridY;
        this.syncSpritePosition();
    }

    get isSpectating(): boolean {
        return this.spectating;
    }

    update(input: InputState, deltaSeconds: number) {
        const spectating = this.isSpectating;

        let moveX = 0;
        let moveY = 0;

        if (input.up) {
            moveX -= 1;
            moveY -= 1;
        }
        if (input.down) {
            moveX += 1;
            moveY += 1;
        }
        if (input.left) {
            moveX -= 0.25;
            moveY += 0.25;
        }
        if (input.right) {
            moveX += 0.25;
            moveY -= 0.25;
        }
        const magnitude = Math.hypot(moveX, moveY);
        if (magnitude > 0) {
            if (!spectating) {
                this.updateDirection(moveX, moveY);

                if (!this.sprite.playing) {
                    this.sprite.play();
                }
                this.weapon?.updateweaponpos(
                    this.sprite.currentFrame,
                    this.direction
                );
            }

            const step = this.speed * deltaSeconds;

            this.gridX += (moveX / magnitude) * step;
            this.gridY += (moveY / magnitude) * step;
        } else {
            if (!spectating) {
                this.sprite.stop();
                this.sprite.texture = this.textures.playerStand;
                if (this.weapon && !this.weapon.isAttacking) {
                    this.weapon?.makevisible();
                    this.weapon.setPosition(-44, -84);
                    this.weapon.setframe(0);
                }
                this.direction = 'down';
            }
        }

        this.gridX = Math.max(0, Math.min(this.mapWidth - 1, this.gridX));
        this.gridY = Math.max(0, Math.min(this.mapHeight - 1, this.gridY));

        this.syncSpritePosition();

        if (this.hittimer > 0) {
            this.hittimer = Math.max(0, this.hittimer - deltaSeconds);
        }
        if (this.hittimer === 0) {
            this.sprite.tint = 0xffffff;
        }
    }

    private updateDirection(moveX: number, moveY: number) {
        const tileMoveX = moveX - moveY;
        const tileMoveY = moveY + moveX;

        const newDirection =
            Math.abs(tileMoveX) > Math.abs(tileMoveY)
                ? tileMoveX < 0
                    ? 'left'
                    : 'right'
                : tileMoveY < 0
                  ? 'up'
                  : 'down';

        if (newDirection !== this.direction || !this.sprite.playing) {
            this.direction = newDirection;
            this.setWalkAnimation();
        }
    }

    hasarmor() {
        return this.Armor;
    }
    setarmor(newarmor: boolean) {
        this.Armor = newarmor;
    }
    setSpectator() {
        this.spectating = true;
        this.sprite.stop();
        this.sprite.texture = this.textures.playerGhost;
        this.weapon?.makeinvisible();
    }
    setAlive() {
        this.spectating = false;
        this.sprite.texture = this.textures.playerStand;
        this.sprite.tint = 0xffffff;
        this.container.visible = true;
        if (this.weapon) {
            this.weapon.makevisible();
        }
    }
    private setWalkAnimation() {
        const animations = {
            down: [this.textures.playerDown1, this.textures.playerDown2],
            up: [this.textures.playerUp1, this.textures.playerUp2],
            left: [this.textures.playerLeft1, this.textures.playerLeft2],
            right: [this.textures.playerRight1, this.textures.playerRight2]
        };

        this.sprite.textures = animations[this.direction];
        this.sprite.gotoAndPlay(0);
    }

    private syncSpritePosition() {
        this.container.x = isoX(this.gridX, this.gridY);
        this.container.y = isoY(this.gridX, this.gridY);
        this.container.zIndex = this.gridX + this.gridY + 1;
    }
    equipWeapon(type: WeaponType | null) {
        if (this.weapon) {
            this.container.removeChild(this.weapon.sprite);
            this.weapon.sprite.destroy();
            this.weapon = undefined;
        }
        switch (type) {
            case null:
                return;
            case 'sword':
                this.weapon = new Sword();
                break;
            case 'dagger':
                this.weapon = new dagger();
                break;
            case 'axe':
                this.weapon = new axe();
                break;
            case 'spear':
                this.weapon = new spear();
                break;
        }
        if (this.weapon) {
            this.weapon.setPosition(-44, -84);
            this.container.addChild(this.weapon.sprite);
        }
    }

    attackanimation() {
        this.weapon?.attack(this.direction);
    }
    hitanimation() {
        this.hittimer = 0.2;
        this.sprite.tint = 0xff9999;
    }
}
