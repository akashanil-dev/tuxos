import { get } from 'node:http';
const socketPath = process.argv[2];
get({ socketPath, path: '/api/health', headers: { host: 'localhost' } }, response => {
  let body = '';
  response.on('data', chunk => body += chunk);
  response.on('end', () => process.exit(response.statusCode === 200 && JSON.parse(body).ok ? 0 : 1));
}).on('error', () => process.exit(1));
