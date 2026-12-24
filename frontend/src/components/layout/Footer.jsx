import React from 'react';
import { Link } from 'react-router-dom';

const Footer = () => {
  return (
    <footer>
      <div className="bg-brand-black py-20 sm:py-28">
        <div className="section-container text-center">
          <h2 className="heading-display text-4xl sm:text-6xl lg:text-7xl text-white mb-6 max-w-4xl mx-auto">
            YOUR ENTIRE CAMPUS,<br />
            <span className="text-brand-yellow">IN ONE PLACE</span>
          </h2>
          <p className="text-white/60 text-sm sm:text-base max-w-xl mx-auto mb-10 font-medium">
            Navigate buildings, discover events, collect digital passes, and connect with your campus community — all from a single portal.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link to="/map" className="btn-pill-yellow">
              EXPLORE CAMPUS MAP
            </Link>
            <Link to="/events" className="btn-pill-outline-white">
              BROWSE EVENTS
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
