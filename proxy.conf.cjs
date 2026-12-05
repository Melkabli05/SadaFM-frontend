const liveCommunicationService = 'https://live-communication-service.onrender.com';
const userService = 'https://SadaFM-user-service.onrender.com';

const proxyTo = (target) => ({
  target,
  changeOrigin: true,
  secure: true,
});

module.exports = {
  '^/api/v1/notifications/internal(?:/|\\?|$)': proxyTo(liveCommunicationService),
  '^/api/v1/users(?:/|\\?|$)': proxyTo(userService),
  '^/api/v1/notifications(?:/|\\?|$)': proxyTo(userService),
  '^/api(?:/|\\?|$)': proxyTo(liveCommunicationService),
};
