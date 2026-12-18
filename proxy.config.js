const proxy = [
  {
    context: ['/api/mayepets'],
    target: 'http://localhost:8080',
    secure: false,
    changeOrigin: true,
    logLevel: 'debug'
  },
  {
    context: ['/api/mayepets/ws'],
    target: 'http://localhost:8080',
    secure: false,
    changeOrigin: true,
    logLevel: 'debug',
    ws: true
  }
];

module.exports = proxy;