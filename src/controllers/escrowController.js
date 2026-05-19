const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../config/database');

function mockMpesaReceipt() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  return 'MPE' + Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function getContract(db, id) {
  return db.prepare('SELECT * FROM contracts WHERE id = ?').get(id);
}

// POST /api/contracts/:id/fund  (employer)
function fund(req, res) {
  try {
    const db = getDb();
    const contract = getContract(db, req.params.id);
    if (!contract) return res.status(404).json({ success: false, message: 'Contract not found' });
    if (contract.employer_id !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Only the employer can fund this contract' });
    }
    if (contract.status !== 'created') {
      return res.status(400).json({ success: false, message: `Cannot fund a contract in status: ${contract.status}` });
    }

    const receipt = mockMpesaReceipt();
    const escrowId = uuidv4();

    db.prepare(
      'INSERT INTO escrows (id, contract_id, mpesa_receipt, amount) VALUES (?,?,?,?)'
    ).run(escrowId, contract.id, receipt, contract.amount);

    db.prepare("UPDATE contracts SET status='funded' WHERE id=?").run(contract.id);

    return res.status(200).json({
      success: true,
      data: { mpesa_receipt: receipt, contract_id: contract.id, amount: contract.amount, status: 'funded' },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// POST /api/contracts/:id/deliver  (freelancer)
function deliver(req, res) {
  try {
    const db = getDb();
    const contract = getContract(db, req.params.id);
    if (!contract) return res.status(404).json({ success: false, message: 'Contract not found' });
    if (contract.freelancer_id !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Only the freelancer can mark delivery' });
    }
    if (contract.status !== 'funded') {
      return res.status(400).json({ success: false, message: `Cannot deliver in status: ${contract.status}` });
    }

    const delivered_at = new Date().toISOString();
    db.prepare("UPDATE contracts SET status='delivered', delivered_at=? WHERE id=?")
      .run(delivered_at, contract.id);

    return res.status(200).json({
      success: true,
      data: { contract_id: contract.id, status: 'delivered', delivered_at },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// POST /api/contracts/:id/approve  (employer)
function approve(req, res) {
  try {
    const db = getDb();
    const contract = getContract(db, req.params.id);
    if (!contract) return res.status(404).json({ success: false, message: 'Contract not found' });
    if (contract.employer_id !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'Only the employer can approve' });
    }
    if (contract.status !== 'delivered') {
      return res.status(400).json({ success: false, message: `Cannot approve in status: ${contract.status}` });
    }

    return approveContractById(db, contract.id, res);
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// Shared approve logic (used by approve route + autoReleaseEscrow)
function approveContractById(db, contractId, res) {
  const contract = getContract(db, contractId);
  const freelancerAmount = +(contract.amount * 0.92).toFixed(2);
  const platformFee      = +(contract.amount * 0.08).toFixed(2);

  db.prepare(
    'INSERT INTO payments (id, contract_id, recipient_id, amount, type) VALUES (?,?,?,?,?)'
  ).run(uuidv4(), contractId, contract.freelancer_id, freelancerAmount, 'freelancer_payout');

  db.prepare(
    'INSERT INTO payments (id, contract_id, recipient_id, amount, type) VALUES (?,?,?,?,?)'
  ).run(uuidv4(), contractId, contract.employer_id, platformFee, 'platform_fee');

  db.prepare("UPDATE contracts SET status='released' WHERE id=?").run(contractId);

  if (res) {
    return res.status(200).json({
      success: true,
      data: {
        contract_id: contractId,
        status: 'released',
        freelancer_payout: freelancerAmount,
        platform_fee: platformFee,
      },
    });
  }
}

// POST /api/contracts/:id/dispute  (either party)
function dispute(req, res) {
  try {
    const db = getDb();
    const contract = getContract(db, req.params.id);
    if (!contract) return res.status(404).json({ success: false, message: 'Contract not found' });

    const isParty =
      contract.employer_id === req.user.userId ||
      contract.freelancer_id === req.user.userId;
    if (!isParty) {
      return res.status(403).json({ success: false, message: 'You are not a party to this contract' });
    }
    if (['released', 'disputed'].includes(contract.status)) {
      return res.status(400).json({ success: false, message: `Cannot dispute a contract in status: ${contract.status}` });
    }

    const { reason } = req.body;
    db.prepare(
      'INSERT INTO disputes (id, contract_id, raised_by, reason) VALUES (?,?,?,?)'
    ).run(uuidv4(), contract.id, req.user.userId, reason);

    db.prepare("UPDATE contracts SET status='disputed' WHERE id=?").run(contract.id);

    return res.status(200).json({
      success: true,
      data: { contract_id: contract.id, status: 'disputed', reason },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

module.exports = { fund, deliver, approve, dispute, approveContractById };
