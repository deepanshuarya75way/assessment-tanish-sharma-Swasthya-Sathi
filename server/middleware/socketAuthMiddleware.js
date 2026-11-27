
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const socketAuthMiddleware = async (socket, next) => {
    try {
        const authHeader = socket.handshake.headers.authorization;

        const token =
            socket.handshake.auth?.token ||
            (authHeader?.startsWith('Bearer ')
                ? authHeader.split(' ')[1]
                : null);

        if (!token) {
            return next(new Error('Authentication required'));
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const user = await User.findById(decoded.id)
            .select('-password');

        if (!user) {
            return next(new Error('User not found'));
        }

        socket.user = {
            id: user._id.toString(),
            role: user.role
        };

        next();

    } catch (error) {
        console.error('Socket authentication failed:', error.message);
        next(new Error('Invalid authentication token'));
    }
};

export default socketAuthMiddleware;
