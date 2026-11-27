
import Appointment from '../models/Appointment.js';
import DoctorProfile from '../models/DoctorProfile.js';

export default function initializeVideoSocket(io) {

    io.on('connection', (socket) => {

        console.log('Authenticated user connected:', socket.user.id);

        // JOIN APPOINTMENT ROOM
        socket.on('join-room', async (appointmentId, callback) => {

            try {

                if (!appointmentId) {
                    return callback?.({
                        success: false,
                        message: 'Appointment ID required'
                    });
                }

                // Find appointment
                const appointment = await Appointment.findById(
                    appointmentId
                );

                if (!appointment) {
                    return callback?.({
                        success: false,
                        message: 'Appointment not found'
                    });
                }

                // Only confirmed appointments can start calls
                if (appointment.status !== 'confirmed') {
                    return callback?.({
                        success: false,
                        message: 'Appointment is not confirmed'
                    });
                }

                // Check patient identity
                const isPatient =
                    appointment.patientId.toString() === socket.user.id;

                // Check doctor identity
                const doctorProfile = await DoctorProfile.findById(
                    appointment.doctorId
                );

                const isDoctor =
                    doctorProfile &&
                    doctorProfile.userId.toString() === socket.user.id;

                // Reject third persons
                if (!isPatient && !isDoctor) {
                    return callback?.({
                        success: false,
                        message: 'You are not authorized to join this call'
                    });
                }

                // Server-generated room ID
                const roomId = `appointment-${appointment._id}`;

                // Prevent more than two distinct users in a room
                const existingSockets = await io.in(roomId).fetchSockets();

                const existingUsers = new Set(
                    existingSockets.map(s => s.data.userId)
                );

                if (
                    !existingUsers.has(socket.user.id) &&
                    existingUsers.size >= 2
                ) {
                    return callback?.({
                        success: false,
                        message: 'This appointment call already has two participants'
                    });
                }

                socket.data.userId = socket.user.id;
                socket.data.appointmentId = appointment._id.toString();

                await socket.join(roomId);

                console.log(
                    `${socket.user.role} joined appointment room: ${roomId}`
                );

                callback?.({
                    success: true,
                    message: 'Successfully joined appointment call',
                    roomId
                });

                // Notify the other participant
                socket.to(roomId).emit('user-joined', {
                    userId: socket.user.id,
                    role: socket.user.role
                });

            } catch (error) {

                console.error('Join room error:', error);

                callback?.({
                    success: false,
                    message: 'Unable to join call'
                });
            }
        });

        // WEBRTC OFFER
        socket.on('offer', (offer) => {

            if (!socket.data.appointmentId) return;

            const roomId = `appointment-${socket.data.appointmentId}`;

            socket.to(roomId).emit('offer', {
                offer,
                from: socket.user.id
            });
        });

        // WEBRTC ANSWER
        socket.on('answer', (answer) => {

            if (!socket.data.appointmentId) return;

            const roomId = `appointment-${socket.data.appointmentId}`;

            socket.to(roomId).emit('answer', {
                answer,
                from: socket.user.id
            });
        });

        // ICE CANDIDATES
        socket.on('ice-candidate', (candidate) => {

            if (!socket.data.appointmentId) return;

            const roomId = `appointment-${socket.data.appointmentId}`;

            socket.to(roomId).emit('ice-candidate', {
                candidate,
                from: socket.user.id
            });
        });

        // DISCONNECT
        socket.on('disconnect', () => {

            if (socket.data.appointmentId) {

                const roomId =
                    `appointment-${socket.data.appointmentId}`;

                socket.to(roomId).emit('user-disconnected', {
                    userId: socket.user.id
                });
            }

            console.log('User disconnected:', socket.user.id);
        });

    });
}
