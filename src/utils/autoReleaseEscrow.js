/**
 * autoReleaseEscrow()
 * Finds all contracts in 'delivered' status where delivered_at is more than 3 days ago,
 * then runs the approve/release logic for each.
 *
 * Standalone utility – no HTTP layer, no cron scheduler needed.
 * Call it from a cron job, a scheduled cloud function, or manually.
 */

const { getDb } = require('../config/database');
const { approveContractById } = require('../controllers/escrowController');

function autoReleaseEscrow() {
  const db = getDb();
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

  const staleContracts = db
    .prepare(`SELECT id FROM contracts
              WHERE status = 'delivered'
                AND delivered_at IS NOT NULL
                AND delivered_at <= ?`)
    .all(threeDaysAgo);

  if (staleContracts.length === 0) {
    console.log('[autoReleaseEscrow] No stale contracts to release.');
    return { released: 0 };
  }

  let released = 0;
  for (const { id } of staleContracts) {
    try {
      approveContractById(db, id, null); // null = no HTTP response needed
      console.log(`[autoReleaseEscrow] Released contract ${id}`);
      released++;
    } catch (err) {
      console.error(`[autoReleaseEscrow] Failed to release contract ${id}:`, err.message);
    }
  }

  return { released, total: staleContracts.length };
}

module.exports = { autoReleaseEscrow };

// Allow running directly:  node src/utils/autoReleaseEscrow.js
if (require.main === module) {
  const result = autoReleaseEscrow();
  console.log('[autoReleaseEscrow] Done:', result);
}
