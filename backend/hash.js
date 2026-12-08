const bcrypt = require('bcryptjs');

const password = process.argv[2] || 'hH01230784495@';
const saltRounds = 10;

bcrypt.hash(password, saltRounds).then((hash) => {
  console.log('PASSWORD:', password);
  console.log('HASH    :', hash);
});
