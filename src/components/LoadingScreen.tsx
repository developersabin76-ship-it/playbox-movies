import React from 'react';
import { MediaCoreLoading, MediaCoreLoadingProps } from './MediaCoreLoading';

export interface LoadingScreenProps {
  onComplete: () => void;
  minDuration?: number;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete, minDuration = 1200 }) => {
  return (
    <MediaCoreLoading
      isOpen={true}
      isReady={true}
      onComplete={onComplete}
      minDuration={minDuration}
      allowSkip={false}
    />
  );
};

export { MediaCoreLoading };
