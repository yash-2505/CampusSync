const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const User = require('../models/User');
const Role = require('../models/Role');
const Admin = require('../models/Admin');
const PasswordReset = require('../models/PasswordReset');
const { JWT_SECRET } = require('../middleware/auth');

const PUBLIC_REGISTER_ROLES = ['Student', 'Club Organizer', 'Faculty/Staff', 'Visitor'];

function formatUserPayload(user) {
  return {
    id: user.User_id,
    name: user.Name,
    email: user.Email,
    collegeId: user.College_id,
    phone: user.Phone,
    status: user.Status,
    role: user.Role?.Role_name || 'Student',
    adminProfile: user.Admin ? {
      admin_id: user.Admin.admin_id,
      department: user.Admin.Department,
      designation: user.Admin.Designation,
      can_approve_events: user.Admin.can_approve_events,
      can_modify_facilities: user.Admin.can_modify_facilities
    } : null
  };
}

function signToken(user) {
  return jwt.sign(
    {
      user: {
        id: user.User_id,
        role: user.Role?.Role_name || 'Student'
      }
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

const register = async (req, res) => {
  try {
    const { Name, Email, Password, Role_name, College_id, Phone } = req.body;

    if (!Name || !Email || !Password || !Role_name) {
      return res.status(400).json({ error: 'Please provide Name, Email, Password, and Role' });
    }

    if (!PUBLIC_REGISTER_ROLES.includes(Role_name)) {
      return res.status(403).json({ error: 'Cannot self-register with that role' });
    }

    const normalizedEmail = Email.trim().toLowerCase();
    const existingUser = await User.findOne({ where: { Email: normalizedEmail } });
    if (existingUser && existingUser.Status !== 'Rejected') {
      return res.status(400).json({ error: 'Email is already in use' });
    }

    const normalizedCollegeId = College_id && College_id.trim() ? College_id.trim() : null;
    if (normalizedCollegeId) {
      const existingCollege = await User.findOne({ where: { College_id: normalizedCollegeId } });
      if (existingCollege && existingCollege.User_id !== existingUser?.User_id) {
        return res.status(400).json({ error: 'College ID is already registered' });
      }
    }

    const role = await Role.findOne({ where: { Role_name } });
    if (!role) {
      return res.status(400).json({ error: 'Invalid role specified' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(Password, salt);

    // Tiered RBAC approval: Visitor activates immediately for demo/guest navigation;
    // Student goes to Faculty/Staff (or Admin); Club Organizer & Faculty/Staff go to Admin.
    const initialStatus = Role_name === 'Visitor' ? 'Active' : 'Pending';

    let savedUser;
    if (existingUser && existingUser.Status === 'Rejected') {
      existingUser.Name = Name.trim();
      existingUser.Password = hashedPassword;
      existingUser.Role_id = role.Role_id;
      existingUser.College_id = normalizedCollegeId;
      existingUser.Phone = Phone ? Phone.trim() : null;
      existingUser.Status = initialStatus;
      savedUser = await existingUser.save();
    } else {
      savedUser = await User.create({
        Name: Name.trim(),
        Email: normalizedEmail,
        Password: hashedPassword,
        Role_id: role.Role_id,
        College_id: normalizedCollegeId,
        Phone: Phone ? Phone.trim() : null,
        Status: initialStatus
      });
    }

    const approvalMessage =
      Role_name === 'Visitor'
        ? 'Visitor account activated! You can sign in immediately.'
        : Role_name === 'Student'
          ? 'Student registration submitted! Pending Faculty/Staff (or Admin) approval.'
          : `${Role_name} registration submitted! Pending Campus Admin approval.`;

    res.status(201).json({
      message: approvalMessage,
      userId: savedUser.User_id,
      status: initialStatus,
      role: Role_name
    });
  } catch (error) {
    console.error('Registration Error:', error);
    res.status(500).json({ error: 'Internal server error during registration' });
  }
};

const login = async (req, res) => {
  try {
    const { Email, Password } = req.body;
    if (!Email || !Password) {
      return res.status(400).json({ error: 'Please provide email and password' });
    }

    const user = await User.findOne({
      where: { Email: Email.trim().toLowerCase() },
      include: [
        { model: Role, attributes: ['Role_name'] },
        { model: Admin, required: false }
      ]
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.Status === 'Suspended') {
      return res.status(403).json({ error: 'Account suspended. Contact Campus Admin.' });
    }
    if (user.Status === 'Rejected') {
      const requestedRole = user.Role?.Role_name || 'user';
      return res.status(403).json({
        error: `Your request as ${requestedRole} has been denied. Please register again or try selecting another role.`
      });
    }
    if (user.Status === 'Pending') {
      const pendingMsg = user.Role?.Role_name === 'Student'
        ? 'Account is pending Faculty/Staff (or Admin) approval.'
        : 'Account is pending Campus Admin approval.';
      return res.status(403).json({ error: pendingMsg });
    }

    const isMatch = await bcrypt.compare(Password, user.Password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = signToken(user);
    res.json({ token, user: formatUserPayload(user) });
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ error: 'Internal server error during login' });
  }
};

const getMe = async (req, res) => {
  res.json({ user: formatUserPayload(req.user) });
};

const forgotPassword = async (req, res) => {
  try {
    const { Email } = req.body;
    if (!Email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const user = await User.findOne({ where: { Email: Email.trim().toLowerCase() } });
    if (!user) {
      return res.status(404).json({ error: 'No account found with that email' });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiry = new Date(Date.now() + 15 * 60 * 1000);

    await PasswordReset.create({
      User_id: user.User_id,
      OTP_Token: otp,
      Expiry_time: expiry,
      Is_used: false
    });

    // Send email if SMTP credentials are configured
    if (process.env.SMTP_HOST && process.env.SMTP_USER) {
      try {
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        });
        await transporter.sendMail({
          from: process.env.SMTP_FROM || 'noreply@campussync.edu',
          to: user.Email,
          subject: 'CampusSync Password Reset OTP',
          text: `Your CampusSync password reset code is ${otp}. It expires in 15 minutes.`
        });
      } catch (mailErr) {
        console.warn('SMTP send failed, falling back to dev OTP response:', mailErr.message);
      }
    }

    res.json({
      message: 'OTP generated and valid for 15 minutes.',
      devOtp: process.env.NODE_ENV === 'production' ? undefined : otp
    });
  } catch (error) {
    console.error('Forgot Password Error:', error);
    res.status(500).json({ error: 'Failed to initiate password reset' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { Email, OTP_Token, New_Password } = req.body;
    if (!Email || !OTP_Token || !New_Password) {
      return res.status(400).json({ error: 'Email, OTP code, and new password are required' });
    }

    const user = await User.findOne({ where: { Email: Email.trim().toLowerCase() } });
    if (!user) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const resetRecord = await PasswordReset.findOne({
      where: { User_id: user.User_id, OTP_Token: OTP_Token.trim(), Is_used: false },
      order: [['Created_at', 'DESC']]
    });

    if (!resetRecord) {
      return res.status(400).json({ error: 'Invalid OTP token' });
    }
    if (new Date() > new Date(resetRecord.Expiry_time)) {
      return res.status(400).json({ error: 'OTP token has expired' });
    }

    const salt = await bcrypt.genSalt(10);
    user.Password = await bcrypt.hash(New_Password, salt);
    await user.save();

    resetRecord.Is_used = true;
    await resetRecord.save();

    res.json({ message: 'Password updated successfully. You may now sign in.' });
  } catch (error) {
    console.error('Reset Password Error:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
};

module.exports = {
  register,
  login,
  getMe,
  forgotPassword,
  resetPassword
};
