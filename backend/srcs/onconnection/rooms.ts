import type { ConnectionContext } from './types.js';
import { onDisconnection } from './onDisconnection.js';

export const registerRoomsHandlers = (context: ConnectionContext) => {
    const { socket, user, roomManager } = context;

    const leaveCurrentRoom = (nextRoomId?: string) => {
        if (!context.currentRoomId || context.currentRoomId === nextRoomId)
            return;

        onDisconnection(socket, user, context.currentRoomId, roomManager);
        socket.leave(context.currentRoomId);
        context.currentRoomId = null;
    };

    socket.on('get_rooms', () => {
        socket.emit('rooms_list', roomManager.getRooms());
    });

    socket.on('get_room_by_code', (data?: { code?: unknown } | null) => {
        const code = data?.code;
        if (typeof code !== 'string' || !/^[A-Z0-9]{6}$/.test(code)) {
            socket.emit('join_error', {
                code: 'invalidRoomCode'
            });

            return;
        }

        const room = roomManager.getRoomByCode(code);

        if (!room) {
            socket.emit('join_error', {
                code: 'roomNotFound'
            });
            return;
        }
        socket.emit('room_info', room.getRoomInfo());
    });

    socket.on('create_room', (data?: { name?: unknown } | null) => {
        const name = data?.name;
        if (typeof name !== 'string') {
            socket.emit('join_error', {
                code: 'invalidRoomName'
            });
            return;
        }
        const trimmedName = name.trim();

        if (!trimmedName) {
            socket.emit('join_error', {
                code: 'roomNameRequired'
            });
            return;
        }

        if (trimmedName.length > 30) {
            socket.emit('join_error', {
                code: 'roomNameTooLong'
            });
            return;
        }
        if (roomManager.nameExists(trimmedName)) {
            socket.emit('join_error', {
                code: 'roomNameTaken'
            });
            return;
        }

        leaveCurrentRoom();
        const roomId = roomManager.createRoom(trimmedName, user.id, socket);

        context.currentRoomId = roomManager.joinRoomById(socket, user, roomId);
    });

    socket.on('join_room', (data?: { roomId?: unknown } | null) => {
        const roomId = data?.roomId;
        if (typeof roomId !== 'string' || !roomId) {
            socket.emit('join_error', {
                code: 'invalidRoom'
            });

            return;
        }

        const room = roomManager.getRoomById(roomId);

        if (!room) {
            socket.emit('join_error', {
                code: 'roomNotFound'
            });

            return;
        }
        leaveCurrentRoom(roomId);
        const check = roomManager.joinRoomById(socket, user, roomId);
        if (check !== null) context.currentRoomId = check;
    });

    socket.on('join_room_code', (data?: { code?: unknown } | null) => {
        const code = data?.code;
        if (typeof code !== 'string' || !/^[A-Z0-9]{6}$/.test(code)) {
            socket.emit('join_error', {
                code: 'invalidRoomCode'
            });
            return null;
        }
        const room = roomManager.getRoomByCode(code);
        if (!room) {
            socket.emit('join_error', { code: 'roomNotFound' });
            return;
        }

        leaveCurrentRoom(room.getRoomId());
        const temp = roomManager.joinRoomByCode(socket, user, code);
        if (temp !== null) context.currentRoomId = temp;
    });

    socket.on('leave_room', () => {
        leaveCurrentRoom();
    });

    socket.on('game_start', () => {
        if (!context.currentRoomId) return;

        const room = roomManager.getRoomById(context.currentRoomId);
        room?.startgame(user.id, socket);
    });
};
