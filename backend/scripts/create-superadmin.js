require('dotenv').config();
const mongoose = require('mongoose');
const readline = require('readline');
const User = require('../models/User');

function ask(question, hidden = false) {
  if (!hidden || !process.stdin.isTTY) {
    return new Promise((resolve) => {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question(question, (answer) => { rl.close(); resolve(answer); });
    });
  }
  return new Promise((resolve) => {
    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    let value = '';
    const onData = (chunk) => {
      const ch = chunk.toString();
      if (ch === '\n' || ch === '\r' || ch === '\u0004') {
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') process.exit(1);
      else if (ch === '\u007f') value = value.slice(0, -1);
      else value += ch;
    };
    process.stdin.on('data', onData);
  });
}

(async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing in backend/.env');
  await mongoose.connect(process.env.MONGO_URI);
  const existing = await User.exists({ role: 'superadmin' });
  if (existing) throw new Error('A superadmin already exists. Bootstrap is closed.');
  const username = (await ask('Superadmin username: ')).trim();
  const name = (await ask('Full name: ')).trim() || 'System Owner';
  const password = await ask('Password (minimum 12 characters): ', true);
  if (username.length < 3 || password.length < 12) throw new Error('Username must be 3+ chars and password 12+ chars.');
  await User.create({ username, name, password, role: 'superadmin', company: null, permissions: [] });
  console.log('Superadmin created successfully. Remove shell access after setup.');
})().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
