import React, { createContext, useContext, useState, ReactNode } from 'react';

interface PlayerContextType {
  activeVideo: any | null;
  setActiveVideo: (video: any | null) => void;
}

const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

export const PlayerProvider = ({ children }: { children: ReactNode }) => {
  const [activeVideo, setActiveVideo] = useState<any | null>(null);

  return (
    <PlayerContext.Provider value={{ activeVideo, setActiveVideo }}>
      {children}
    </PlayerContext.Provider>
  );
};

export const usePlayer = () => {
  const context = useContext(PlayerContext);
  if (!context) throw new Error("usePlayer must be used within PlayerProvider");
  return context;
};
