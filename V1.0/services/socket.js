let io = null;

const init = (socketIo) => {
  io = socketIo;

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Join room by user role/id
    socket.on('join', (data) => {
      if (data.userId) socket.join(`user_${data.userId}`);
      if (data.role) socket.join(`role_${data.role}`);
      if (data.institutionId) socket.join(`institution_${data.institutionId}`);
      if (data.mobilizationId) socket.join(`mobilization_${data.mobilizationId}`);
    });

    // GPS tracking for mobilizations
    socket.on('gps_update', (data) => {
      if (data.mobilizationId) {
        socket.to(`mobilization_${data.mobilizationId}`).emit('attendee_location', {
          userId: data.userId,
          lat: data.lat,
          lng: data.lng,
          timestamp: new Date()
        });
      }
    });

    // Mobilization chat
    socket.on('mob_chat_message', (data) => {
      if (data.mobilizationId) {
        io.to(`mobilization_${data.mobilizationId}`).emit('mob_chat_new', data);
      }
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
    });
  });
};

const emitToUser = (userId, event, data) => {
  if (io) io.to(`user_${userId}`).emit(event, data);
};

const emitToRole = (role, event, data) => {
  if (io) io.to(`role_${role}`).emit(event, data);
};

const emitToInstitution = (institutionId, event, data) => {
  if (io) io.to(`institution_${institutionId}`).emit(event, data);
};

const emitToMobilization = (mobilizationId, event, data) => {
  if (io) io.to(`mobilization_${mobilizationId}`).emit(event, data);
};

const emitToAll = (event, data) => {
  if (io) io.emit(event, data);
};

module.exports = {
  init,
  emitToUser,
  emitToRole,
  emitToInstitution,
  emitToMobilization,
  emitToAll
};
