'use strict';

const crypto = require('crypto');

/** In-memory stand-in with the three core dataService methods analytics uses. */
function memoryDataService() {
  const containers = new Map();
  return {
    async createContainer(name) {
      if (!containers.has(name)) containers.set(name, new Map());
    },
    async add(name, record) {
      if (!containers.has(name)) containers.set(name, new Map());
      const id = crypto.randomUUID();
      containers.get(name).set(id, { ...record, id });
      return id;
    },
    async listAll(name) {
      return [...(containers.get(name)?.values() || [])];
    },
  };
}

module.exports = { memoryDataService };
