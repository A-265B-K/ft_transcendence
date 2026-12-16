import { useRef, useState } from 'react';
import { t } from 'i18next';
import type { WeaponType } from '../game/entities/weapons/weapon';
import { getSocket } from '../socket';
import { imageUrl } from '../game/assets/assetUrls';
import type { PlayerData, PlayerInventory } from '../types/game';

const daggerIcon = imageUrl('weapons/dagger/dagger1.png');
const swordIcon = imageUrl('weapons/sword/sword1.png');
const spearIcon = imageUrl('weapons/spear/spear1.png');
const axeIcon = imageUrl('weapons/axe/axe1.png');
const catapultIcon = imageUrl('catapult/down.png');

const weaponrecipes = {
    dagger: { wood: 15, iron: 15, castle_level: 1, icon: daggerIcon },
    sword: { wood: 30, iron: 20, castle_level: 2, icon: swordIcon },
    spear: { wood: 30, iron: 20, castle_level: 3, icon: spearIcon },
    axe: { wood: 20, iron: 30, castle_level: 4, icon: axeIcon }
};

const castleUpgradeRecipes: Partial<
    Record<number, { wood: number; iron: number }>
> = {
    2: { wood: 50, iron: 30 },
    3: { wood: 100, iron: 60 },
    4: { wood: 100, iron: 60 }
};

export function Forgemenu({
    onEquip,
    castleLevel,
    inventory,
    onUpgrade,
    upgrading,
    opponents,
    onInventoryChange
}: {
    onEquip: (
        weapon: WeaponType,
        inventory: { wood: number; iron: number }
    ) => void;
    castleLevel: number;
    inventory: { wood: number; iron: number };
    onUpgrade: () => void;
    upgrading: boolean;
    opponents: PlayerData[];
    onInventoryChange: (inventory: { wood: number; iron: number }) => void;
}) {
    const [open, setOpen] = useState(false);
    const targetDialog = useRef<HTMLDialogElement>(null);
    const purchasePending = useRef(false);
    const [purchasingCatapult, setPurchasingCatapult] = useState(false);
    const [equippingArmor, setEquippingArmor] = useState(false);
    const upgradeCost = castleUpgradeRecipes[castleLevel + 1];
    const atMaxLevel = castleLevel >= 4;
    const canAffordUpgrade =
        !!upgradeCost &&
        inventory.wood >= upgradeCost.wood &&
        inventory.iron >= upgradeCost.iron;
    const canAffordCatapult = inventory.wood >= 50 && inventory.iron >= 50;
    const validTargets = opponents.filter(
        (player) => (player.castleHp ?? 0) > 0
    );

    function craftweapon(weapon: WeaponType) {
        type craftresult =
            | {
                  success: true;
                  weapon: WeaponType;
                  inventory: { wood: number; iron: number };
              }
            | { success: false };
        const socket = getSocket();
        if (!socket?.connected) return;
        socket.emit('craftweapon', { weapon }, (result: craftresult) => {
            if (result.success) {
                onEquip(result.weapon, result.inventory);
            } else {
                console.log('crafting error');
            }
        });
    }
    function equiparmor() {
        if (equippingArmor || upgrading || castleLevel < 3) return;

        const socket = getSocket();
        if (!socket?.connected) return;

        setEquippingArmor(true);
        socket.timeout(5000).emit('equiparmor', {}, () => {
            setEquippingArmor(false);
        });
    }

    function buyCatapult(targetUserId: string) {
        targetDialog.current?.close();
        if (purchasePending.current) return;
        const socket = getSocket();
        if (!socket?.connected) return;

        purchasePending.current = true;
        setPurchasingCatapult(true);
        socket.emit(
            'new_catapult',
            { targetUserId },
            (
                result: { ok: false } | { ok: true; inventory: PlayerInventory }
            ) => {
                purchasePending.current = false;
                setPurchasingCatapult(false);
                if (!result?.ok) return;

                onInventoryChange(result.inventory);
            }
        );
    }

    return (
        <div>
            <div className="absolute bottom-24 right-4 z-50 text-white">
                <button
                    type="button"
                    onClick={() => setOpen(!open)}
                    aria-expanded={open}
                    className="rounded-lg bg-amber-600 px-3 py-2"
                >
                    {open ? t('closeForge') : t('openForge')}
                </button>

                {open && (
                    <section
                        aria-label={t('forge')}
                        className="mt-2 max-h-[calc(100dvh-10rem)] w-64 overflow-y-auto rounded-xl bg-slate-900 p-4"
                    >
                        <h2 className="mb-3 text-lg font-bold">{t('forge')}</h2>

                        <p>{t('chooseWeaponToCraft')}</p>

                        <div className="mt-3 flex flex-col gap-2">
                            {Object.entries(weaponrecipes).map(
                                ([weapon, recipe]) => (
                                    <button
                                        key={weapon}
                                        type="button"
                                        onClick={() =>
                                            craftweapon(
                                                weapon as keyof typeof weaponrecipes
                                            )
                                        }
                                        disabled={
                                            inventory.wood < recipe.wood ||
                                            inventory.iron < recipe.iron ||
                                            castleLevel < recipe.castle_level
                                        }
                                        className="flex items-center gap-3 rounded-lg bg-slate-700 px-3 py-2 text-left hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <img
                                            src={recipe.icon}
                                            alt=""
                                            className="h-10 w-10 shrink-0 object-contain"
                                        />
                                        <span>
                                            <span className="block font-bold capitalize">
                                                {t(weapon)}
                                            </span>

                                            <span className="block text-sm text-slate-300">
                                                {recipe.wood} {t('wood')} ·{' '}
                                                {recipe.iron} {t('iron')}
                                            </span>
                                        </span>
                                    </button>
                                )
                            )}
                            <button
                                type="button"
                                onClick={() =>
                                    targetDialog.current?.showModal()
                                }
                                disabled={!canAffordCatapult || castleLevel < 2}
                                className="flex items-center gap-3 rounded-lg bg-slate-700 px-3 py-2 text-left hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <img
                                    src={catapultIcon}
                                    alt=""
                                    className="h-10 w-10 shrink-0 object-contain"
                                />
                                <span>
                                    <span className="block font-bold capitalize">
                                        {t('buyCatapult')}
                                    </span>
                                    <span className="block text-sm text-slate-300">
                                        50 {t('wood')} · 50 {t('iron')}
                                    </span>
                                </span>
                            </button>
                        </div>
                        <section
                            aria-label={t('armor')}
                            className="mt-4 border-t border-slate-700 pt-4"
                        >
                            <button
                                type="button"
                                onClick={equiparmor}
                                disabled={
                                    castleLevel < 3 ||
                                    equippingArmor ||
                                    upgrading
                                }
                                aria-busy={equippingArmor}
                                className="w-full rounded-lg bg-slate-700 px-3 py-2 text-left hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <span className="block font-bold">
                                    {equippingArmor
                                        ? t('equippingArmor')
                                        : t('equipArmor')}
                                </span>

                                <span className="block text-sm text-slate-300">
                                    {castleLevel < 3
                                        ? t('requiresCastleLevel', { level: 3 })
                                        : t('armorDamageReduction')}
                                </span>
                            </button>
                        </section>
                        <section
                            aria-label={t('castle')}
                            className="mt-4 border-t border-slate-700 pt-4"
                        >
                            <button
                                type="button"
                                onClick={onUpgrade}
                                disabled={
                                    upgrading || atMaxLevel || !canAffordUpgrade
                                }
                                aria-busy={upgrading}
                                className="w-full rounded-lg bg-amber-600 px-3 py-2 text-left font-bold hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <span className="block">
                                    {upgrading
                                        ? t('upgrading')
                                        : atMaxLevel
                                          ? t('maxLevel')
                                          : t('upgradeCastle')}
                                </span>
                                {upgradeCost && (
                                    <span className="block text-sm font-normal">
                                        {upgradeCost.wood} {t('wood')} ·{' '}
                                        {upgradeCost.iron} {t('iron')}
                                    </span>
                                )}
                            </button>
                        </section>
                        <dialog
                            ref={targetDialog}
                            aria-labelledby="catapult-target-title"
                            onKeyDown={(event) => event.stopPropagation()}
                            className="fixed m-auto w-80 max-w-[calc(100%-2rem)] rounded-xl bg-slate-900 p-4 text-white backdrop:bg-black/60"
                        >
                            <h2
                                id="catapult-target-title"
                                className="text-lg font-bold"
                            >
                                {t('chooseTarget')}
                            </h2>
                            <div className="mt-3 flex flex-col gap-2">
                                {validTargets.map((player) => (
                                    <button
                                        key={player.userId}
                                        type="button"
                                        onClick={() =>
                                            buyCatapult(player.userId)
                                        }
                                        disabled={purchasingCatapult}
                                        className="rounded-lg bg-slate-700 px-3 py-2 text-left hover:bg-slate-600 disabled:opacity-50"
                                    >
                                        <span className="block font-bold">
                                            {player.username}
                                        </span>
                                        <span className="block text-sm text-slate-300">
                                            {t('castleStats', {
                                                level: player.inventory
                                                    .castleLevel,
                                                hp: player.castleHp ?? 0
                                            })}
                                        </span>
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={() => targetDialog.current?.close()}
                                className="mt-4 rounded-lg bg-slate-700 px-3 py-2 hover:bg-slate-600 disabled:opacity-50"
                            >
                                {t('cancel')}
                            </button>
                        </dialog>
                    </section>
                )}
            </div>
        </div>
    );
}
