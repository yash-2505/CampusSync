import React from 'react';

// Logo: Modern CampusSync solid brand logo + typography
const Logo = ({ size = 'default', showText = true }) => {
  const badgeSize = size === 'small' ? 'w-8 h-8' : size === 'large' ? 'w-12 h-12' : 'w-9 h-9';
  const textSize = size === 'small' ? 'text-base' : size === 'large' ? 'text-2xl' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5 group cursor-pointer">
      <img 
        src="/campus_logo.svg" 
        alt="CampusSync Logo" 
        className={`${badgeSize} rounded-xl object-contain shadow-xs transition-all duration-300 group-hover:scale-105 group-hover:shadow-[0_4px_16px_rgba(245,158,11,0.2)]`} 
      />
      {showText && (
        <span className={`${textSize} font-bold tracking-tight text-brand-black`}>
          Campus<span className="text-amber-500">Sync</span>
        </span>
      )}
    </div>
  );
};

export default Logo;
