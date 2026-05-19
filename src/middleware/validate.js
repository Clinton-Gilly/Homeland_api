const { validationResult } = require('express-validator');

/**
 * Runs after express-validator chains.
 * If errors exist, returns 422 with field-level messages.
 */
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const fieldErrors = {};
    errors.array().forEach(e => {
      if (!fieldErrors[e.path]) fieldErrors[e.path] = e.msg;
    });
    return res.status(422).json({ success: false, errors: fieldErrors });
  }
  next();
}

module.exports = { validate };
