import React from 'react';
import { useSearchParams } from 'react-router-dom';
import CampusMap from '../components/CampusMap';

const MapPage = () => {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const targetLocationId = searchParams.get('to') || null;

  return (
    <div className="w-full h-[calc(100vh-72px)] overflow-hidden bg-brand-off-white">
      <CampusMap initialQuery={initialQuery} targetLocationId={targetLocationId} />
    </div>
  );
};

export default MapPage;
