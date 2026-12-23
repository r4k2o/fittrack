// An in-memory IndexedDB for Dexie, so the schema and storage rules run in Node.
import 'fake-indexeddb/auto'

// Some Safari versions fail to open a cursor over distinct keys while an index is empty.
// Here such a cursor always fails, so nothing that needs one gets past the tests.
for (const source of [IDBIndex.prototype, IDBObjectStore.prototype] as IDBObjectStore[]) {
  const { openCursor, openKeyCursor } = source
  const refuse = (direction?: IDBCursorDirection) => {
    if (direction?.endsWith('unique')) throw new DOMException('Unable to open cursor', 'UnknownError')
  }
  source.openCursor = function (query, direction) {
    refuse(direction)
    return openCursor.call(this, query, direction)
  }
  source.openKeyCursor = function (query, direction) {
    refuse(direction)
    return openKeyCursor.call(this, query, direction)
  }
}
