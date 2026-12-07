'use strict';

/**
 * Event storage on a nooblyjs-core dataService container. Core's memory provider has no
 * query push-down, so reads load the container and the query module filters it.
 */
function createStore({ dataService, container }) {
  return {
    container,
    async init() {
      await dataService.createContainer(container);
    },
    async addMany(records) {
      const ids = [];
      for (const record of records) ids.push(await dataService.add(container, record));
      return ids;
    },
    async all() {
      const items = await dataService.listAll(container);
      return Array.isArray(items) ? items : [];
    },
  };
}

module.exports = { createStore };
