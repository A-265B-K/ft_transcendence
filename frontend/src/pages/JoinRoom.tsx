import { connectSocket } from '../socket';
import { useEffect, useState } from 'react';
import type { JoinedPayload } from '../types/game';
import { t } from 'i18next';
import { translateServerMessage } from '../i18n/serverMessage';

type LobbyRoom = {
    roomId: string;
    name: string;
    code?: string;
    playerCount: number;
    maxPlayers: number;
};

type JoinRoomProps = {
    onBack: () => void;
    onJoined: (data: JoinedPayload) => void;
};

export default function JoinRoom({ onBack, onJoined }: JoinRoomProps) {
    const [loading, setLoading] = useState(false);
    const [roomCode, setRoomCode] = useState('');
    const [error, setError] = useState('');
    const [rooms, setRooms] = useState<LobbyRoom[]>([]);

    function loadRooms() {
        if (loading) return;

        setError('');

        const socket = connectSocket();

        socket.once('rooms_list', (roomList: LobbyRoom[]) => {
            setRooms(roomList);
        });

        socket.once('join_error', (payload: { code?: string }) => {
            setError(translateServerMessage(payload, 'roomJoinFailed'));
        });

        socket.emit('get_rooms');
    }

    useEffect(() => {
        const socket = connectSocket();

        const handleRoomsList = (roomList: LobbyRoom[]) => {
            console.log('Available rooms:', roomList);

            setRooms(roomList);
        };

        const handleJoinError = (payload: { code?: string }) => {
            setError(translateServerMessage(payload, 'roomJoinFailed'));
        };

        socket.on('rooms_list', handleRoomsList);

        socket.on('join_error', handleJoinError);

        socket.emit('get_rooms');

        return () => {
            socket.off('rooms_list', handleRoomsList);

            socket.off('join_error', handleJoinError);
        };
    }, []);

    function joinSelectedRoom(roomId: string) {
        if (loading) return;

        setLoading(true);
        setError('');

        const socket = connectSocket();

        socket.once('joined', (data: JoinedPayload) => {
            console.log('Joined room:', data);

            setLoading(false);
            onJoined(data);
        });

        socket.once('join_error', (payload: { code?: string }) => {
            setError(translateServerMessage(payload, 'roomJoinFailed'));
            setLoading(false);
        });

        socket.emit('join_room', {
            roomId
        });
    }

    function joinWithCode() {
        if (loading) return;

        const code = roomCode.trim().toUpperCase();

        if (!code) {
            setError('enterRoomCode');
            return;
        }

        if (!/^[A-Z0-9]{6}$/.test(code)) {
            setError('invalidRoomCode');
            return;
        }

        setLoading(true);
        setError('');

        const socket = connectSocket();

        const handleJoined = (data: JoinedPayload) => {
            socket.off('join_error', handleJoinError);
            setLoading(false);
            onJoined(data);
        };

        const handleJoinError = (payload: { code?: string }) => {
            socket.off('joined', handleJoined);
            setError(translateServerMessage(payload, 'roomJoinFailed'));
            setLoading(false);
        };

        socket.once('joined', handleJoined);
        socket.once('join_error', handleJoinError);

        socket.emit('join_room_code', {
            code
        });
    }

    return (
        <div className="grid min-h-dvh w-full min-w-0 overflow-x-hidden place-items-center bg-gradient-to-b from-[#10212a] to-[#081016] px-4 text-[#f4f7fb]">
            <div className="my-auto w-full min-w-0 max-w-xl rounded-3xl border border-white/10 bg-[#081016]/80 p-5 text-center shadow-2xl backdrop-blur-md sm:p-4">
                <h2 className="mb-2 text-2xl font-bold">{t('joinRoom')}</h2>

                <p className="mb-6 text-white/60">{t('gameLobby')}</p>

                {error && (
                    <div className="mb-4 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-300 break-words">
                        {t(error, { defaultValue: error })}
                    </div>
                )}

                <div className="grid min-w-0 gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-lg font-bold">
                            {t('availableRooms')}
                        </h3>

                        <button
                            type="button"
                            onClick={loadRooms}
                            disabled={loading}
                            className="shrink-0 text-sm text-white/50 transition hover:text-white"
                        >
                            {t('refresh')}
                        </button>
                    </div>

                    {rooms.length === 0 ? (
                        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-6">
                            <p className="text-sm text-white/50">
                                {t('noRooms')}
                            </p>

                            <p className="mt-1 text-xs text-white/30">
                                {t('inviteFriends')}
                            </p>
                        </div>
                    ) : (
                        <div className="grid max-h-80 gap-2 overflow-y-auto">
                            {rooms.map((room) => (
                                <div
                                    key={room.roomId}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-4"
                                >
                                    <div className="min-w-0 flex-1 text-left">
                                        <p className="truncate font-bold">
                                            {room.name}
                                        </p>

                                        <p className="text-sm text-white/50">
                                            {room.playerCount} /{' '}
                                            {room.maxPlayers} {t('players')}
                                        </p>

                                        {room.code && (
                                            <p className="mt-1 text-xs text-white/30">
                                                {t('code')}: {room.code}
                                            </p>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            joinSelectedRoom(room.roomId)
                                        }
                                        disabled={
                                            loading ||
                                            room.playerCount >= room.maxPlayers
                                        }
                                        className="shrink-0 rounded-xl bg-[#ffcf5c] px-4 py-2 font-bold text-[#10212a] transition hover:brightness-110 disabled:opacity-40"
                                    >
                                        {t('join')}
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                        <input
                            type="text"
                            value={roomCode}
                            onChange={(event) =>
                                setRoomCode(event.target.value)
                            }
                            placeholder={t('roomCode')}
                            maxLength={6}
                            disabled={loading}
                            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-center uppercase outline-none placeholder:text-white/30 focus:border-[#ffcf5c] disabled:opacity-50"
                        />

                        <button
                            type="button"
                            onClick={joinWithCode}
                            disabled={loading}
                            className="w-full min-w-0 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-bold transition hover:bg-white/10 disabled:opacity-50 sm:w-auto sm:text-base"
                        >
                            {t('join')}
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={onBack}
                        disabled={loading}
                        className="mt-3 rounded-xl border border-white/15 bg-transparent px-4 py-3 text-[#f4f7fb] transition hover:bg-white/10"
                    >
                        {t('back')}
                    </button>
                </div>
            </div>
        </div>
    );
}
