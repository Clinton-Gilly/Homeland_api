const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../config/database');

// GET /api/jobs
function listJobs(req, res) {
  try {
    const db = getDb();
    const {
      search, category, location,
      budget_min, budget_max,
      sort = 'newest',
      page = 1, limit = 10,
    } = req.query;

    let where = [];
    let params = [];

    if (search) {
      where.push("(j.title LIKE ? OR j.description LIKE ?)");
      params.push(`%${search}%`, `%${search}%`);
    }
    if (category) { where.push("j.category = ?"); params.push(category); }
    if (location)  { where.push("j.location = ?");  params.push(location); }
    if (budget_min) { where.push("j.budget >= ?"); params.push(Number(budget_min)); }
    if (budget_max) { where.push("j.budget <= ?"); params.push(Number(budget_max)); }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const orderMap = {
      newest:      'j.created_at DESC',
      budget_high: 'j.budget DESC',
      budget_low:  'j.budget ASC',
    };
    const orderClause = orderMap[sort] || orderMap.newest;

    const offset = (Number(page) - 1) * Number(limit);

    const total = db
      .prepare(`SELECT COUNT(*) as cnt FROM jobs j ${whereClause}`)
      .get(...params).cnt;

    const jobs = db
      .prepare(`SELECT j.*, u.name AS employer_name,
                  (SELECT COUNT(*) FROM proposals p WHERE p.job_id = j.id) AS proposal_count
                FROM jobs j
                JOIN users u ON u.id = j.employer_id
                ${whereClause}
                ORDER BY ${orderClause}
                LIMIT ? OFFSET ?`)
      .all(...params, Number(limit), offset);

    return res.status(200).json({
      success: true,
      data: { jobs, total, page: Number(page), limit: Number(limit) },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// POST /api/jobs  (employer only)
function createJob(req, res) {
  try {
    const db = getDb();
    const { title, description, category, location, budget } = req.body;
    const id = uuidv4();

    db.prepare(
      'INSERT INTO jobs (id, employer_id, title, description, category, location, budget) VALUES (?,?,?,?,?,?,?)'
    ).run(id, req.user.userId, title, description, category, location, Number(budget));

    const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id);
    return res.status(201).json({ success: true, data: { job } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// GET /api/jobs/:id  (public)
function getJob(req, res) {
  try {
    const db = getDb();
    const job = db
      .prepare(`SELECT j.*, u.name AS employer_name,
                  (SELECT COUNT(*) FROM proposals p WHERE p.job_id = j.id) AS proposal_count
                FROM jobs j
                JOIN users u ON u.id = j.employer_id
                WHERE j.id = ?`)
      .get(req.params.id);

    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
    return res.status(200).json({ success: true, data: { job } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// POST /api/jobs/:id/proposals  (freelancer only)
function submitProposal(req, res) {
  try {
    const db = getDb();
    const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });

    // Duplicate check
    const dup = db
      .prepare('SELECT id FROM proposals WHERE job_id = ? AND freelancer_id = ?')
      .get(req.params.id, req.user.userId);
    if (dup) {
      return res.status(409).json({ success: false, message: 'You have already submitted a proposal for this job' });
    }

    const { cover_letter, proposed_budget, timeline_days } = req.body;
    const id = uuidv4();

    db.prepare(
      'INSERT INTO proposals (id, job_id, freelancer_id, cover_letter, proposed_budget, timeline_days) VALUES (?,?,?,?,?,?)'
    ).run(id, req.params.id, req.user.userId, cover_letter, Number(proposed_budget), Number(timeline_days));

    const proposal = db.prepare('SELECT * FROM proposals WHERE id = ?').get(id);
    return res.status(201).json({ success: true, data: { proposal } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// PUT /api/jobs/:id/proposals/:proposalId/accept  (employer, must own job)
function acceptProposal(req, res) {
  try {
    const db = getDb();
    const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
    if (job.employer_id !== req.user.userId) {
      return res.status(403).json({ success: false, message: 'You do not own this job' });
    }

    const proposal = db
      .prepare('SELECT * FROM proposals WHERE id = ? AND job_id = ?')
      .get(req.params.proposalId, req.params.id);
    if (!proposal) return res.status(404).json({ success: false, message: 'Proposal not found' });

    // Accept target, reject the rest
    db.prepare("UPDATE proposals SET status='accepted' WHERE id = ?").run(proposal.id);
    db.prepare("UPDATE proposals SET status='rejected' WHERE job_id = ? AND id != ?")
      .run(req.params.id, proposal.id);

    // Create contract
    const contractId = uuidv4();
    db.prepare(
      `INSERT INTO contracts (id, job_id, proposal_id, employer_id, freelancer_id, amount)
       VALUES (?,?,?,?,?,?)`
    ).run(contractId, job.id, proposal.id, job.employer_id, proposal.freelancer_id, proposal.proposed_budget);

    const contract = db.prepare('SELECT * FROM contracts WHERE id = ?').get(contractId);
    return res.status(200).json({ success: true, data: { contract } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

module.exports = { listJobs, createJob, getJob, submitProposal, acceptProposal };
