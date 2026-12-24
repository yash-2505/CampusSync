import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Lock, Phone, ArrowRight } from 'lucide-react';
import { API_BASE } from '../lib/api';

const Register = () => {
  const [formData, setFormData] = useState({
    Name: '',
    Email: '',
    Password: '',
    Role_name: 'Student',
    Phone: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (res.ok) {
        navigate('/login', {
          state: {
            infoMessage: data.message,
            email: formData.Email
          }
        });
      } else {
        setError(data.error || 'Registration failed');
      }
    } catch (err) {
      console.error(err);
      setError('Network connection error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="max-w-md w-full bg-white p-8 sm:p-10 rounded-2xl border border-brand-gray-light shadow-card-hover">

        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-full bg-brand-yellow flex items-center justify-center font-condensed font-bold text-brand-black text-xl leading-none mx-auto mb-4">
            CS
          </div>
          <h2 className="heading-display text-3xl text-brand-black">CREATE ACCOUNT</h2>
          <p className="text-brand-gray text-xs mt-1">Register for campus navigation and event passes.</p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-bold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label-dbtm">Full Name</label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={15} />
              <input
                type="text" name="Name" required value={formData.Name}
                onChange={handleChange} placeholder="e.g. Jordan Hayes"
                className="input-dbtm pl-10"
              />
            </div>
          </div>

          <div>
            <label className="label-dbtm">University Email</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={15} />
              <input
                type="email" name="Email" required value={formData.Email}
                onChange={handleChange} placeholder="jordan.hayes@campus.edu"
                className="input-dbtm pl-10"
              />
            </div>
          </div>

          <div>
            <label className="label-dbtm">Phone (Optional)</label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={14} />
              <input
                type="text" name="Phone" value={formData.Phone}
                onChange={handleChange} placeholder="+91-98765-00000"
                className="input-dbtm pl-10"
              />
            </div>
          </div>

          <div>
            <label className="label-dbtm">Campus Role</label>
            <select name="Role_name" value={formData.Role_name} onChange={handleChange} className="input-dbtm">
              <option value="Student">Student (Requires Faculty/Staff Approval)</option>
              <option value="Club Organizer">Club Organizer (Requires Admin Approval)</option>
              <option value="Faculty/Staff">Faculty / Staff (Requires Admin Approval)</option>
              <option value="Visitor">Visitor (Instant Access for Campus Demo)</option>
            </select>
            <p className="mt-1.5 text-[11px] text-brand-gray font-medium">
              {formData.Role_name === 'Visitor'
                ? 'Visitor accounts are activated immediately with interactive campus map access.'
                : formData.Role_name === 'Student'
                  ? 'Security check: Student requests are sent to Faculty/Staff (or Admin) for approval.'
                  : 'Security check: Club Organizer and Faculty/Staff accounts require Campus Admin approval.'}
            </p>
          </div>

          <div>
            <label className="label-dbtm">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={15} />
              <input
                type="password" name="Password" required minLength={6} value={formData.Password}
                onChange={handleChange} placeholder="••••••••"
                className="input-dbtm pl-10"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-pill-yellow w-full justify-center cursor-pointer mt-2">
            {loading ? 'CREATING ACCOUNT...' : 'REGISTER'} <ArrowRight size={14} />
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-brand-gray">
          Already registered?{' '}
          <Link to="/login" className="font-bold text-brand-black hover:text-brand-yellow transition-colors">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
