const fs = require('fs');
const path = require('path');

// Mémoire de conversation persistante (JSON), limitée à maxHistory messages par conversation.
class Memory {
  constructor(file, maxHistory = 20) {
    this.file = file;
    this.max = maxHistory;
    this.data = {};
    try {
      this.data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {}
  }

  get(key) {
    return this.data[key] || [];
  }

  push(key, ...msgs) {
    const arr = (this.data[key] = (this.data[key] || []).concat(msgs));
    if (arr.length > this.max) this.data[key] = arr.slice(-this.max);
  }

  reset(key) {
    delete this.data[key];
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Memory };
