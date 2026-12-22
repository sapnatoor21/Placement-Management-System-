const { sendEmail, sendApplicationStatusEmail } = require("./emailService");

async function sendApplicationUpdate(to, companyName, status, jobRole, note = "", studentName = "") {
  return sendApplicationStatusEmail({
    to,
    studentName,
    companyName,
    jobRole,
    status,
    note,
  });
}

module.exports = { sendEmail, sendApplicationUpdate };
