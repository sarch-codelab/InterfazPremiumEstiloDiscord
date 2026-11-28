import { useState, useRef, useEffect, useMemo } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { ServerSidebar } from './components/ServerSidebar';
import { ChannelSidebar } from './components/ChannelSidebar';
import { ChatArea } from './components/ChatArea';
import { MembersList } from './components/MembersList';
import { MusicPlayer } from './components/MusicPlayer';
import { SettingsOverlay } from './components/SettingsOverlay';
import { HomeSidebar } from './components/HomeSidebar';
import { HomePage } from './components/HomePage';
import { LoadingScreen } from './components/LoadingScreen';
import { UserPanel } from './components/UserPanel';

const channelMap: Record<string, { name: string; type: 'text' | 'voice' }> = {
  '1': { name: 'general', type: 'text' },
  '2': { name: 'random', type: 'text' },
  '3': { name: 'memes', type: 'text' },
  '4': { name: 'resources', type: 'text' },
  '5': { name: 'General', type: 'voice' },
  '6': { name: 'Gaming', type: 'voice' },
  '7': { name: 'Music', type: 'voice' },
};

export default function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHome, setIsHome] = useState(true);
  const [showMembersList, setShowMembersList] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(240);
  const [isMusicVisible, setIsMusicVisible] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDM, setSelectedDM] = useState<string | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null);
  const [theme, setTheme] = useState<'default' | 'deep' | 'gray'>(() => {
    const saved = localStorage.getItem('app-theme');
    return saved === 'deep' || saved === 'gray' ? saved : 'default';
  });
  const [isMobile, setIsMobile] = useState(false);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const selectedChannelName = useMemo(() => selectedChannel ? channelMap[selectedChannel]?.name || selectedChannel : null, [selectedChannel]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('app-theme', theme);
  }, [theme]);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 2200);
    return () => clearTimeout(timer);
  }, []);

  // On mobile, hide server sidebar when in chat (DM or channel)
  const showServerSidebar = !isMobile || (!selectedDM && !selectedChannel);

  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    resizeRef.current = { startX: e.clientX, startWidth: sidebarWidth };

    const onMove = (ev: PointerEvent) => {
      if (!resizeRef.current) return;
      const delta = ev.clientX - resizeRef.current.startX;
      const next = Math.min(380, Math.max(220, resizeRef.current.startWidth + delta));
      setSidebarWidth(next);
    };

    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleHomeClick = () => {
    setIsHome(true);
    setSelectedDM(null);
    setSelectedChannel(null);
  };

  const handleServerClick = () => {
    setIsHome(false);
    setSelectedDM(null);
    setSelectedChannel(null);
  };

  const handleOpenDM = (id: string) => {
    setSelectedDM(id);
  };

  const handleCloseDM = () => {
    setSelectedDM(null);
  };

  const handleSelectChannel = (id: string | null) => {
    setSelectedChannel(id);
  };

  const handleCloseChannel = () => {
    setSelectedChannel(null);
  };

  return (
    <div className="size-full flex flex-col bg-(--app-bg-1) font-['Inter',sans-serif] overflow-hidden">
      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Server Navigation Sidebar - Hidden on mobile when in chat */}
        {showServerSidebar && (
          <div className="w-[72px] flex-shrink-0">
            <ServerSidebar
              activeView={isHome ? 'home' : 'server'}
              onHomeClick={handleHomeClick}
              onServerClick={handleServerClick}
            />
          </div>
        )}

        {isHome ? (
          <div className="flex-1 flex min-w-0">
            {isMobile && selectedDM ? (
              <>
                {/* Mobile: DM open fullscreen */}
                <div className="flex-1 min-w-0 flex flex-col">
<HomePage
                      onToggleMusic={() => setIsMusicVisible(!isMusicVisible)}
                      musicActive={isMusicVisible}
                      selectedDM={selectedDM}
                      onOpenDM={handleOpenDM}
                      onCloseDM={handleCloseDM}
                    />
                </div>
              </>
            ) : (
              <>
                {/* Desktop or mobile with no DM selected */}
                <div className="flex-1 flex min-w-0">
                  {/* Sidebar panel: desktop fixed width, mobile takes remaining space */}
                  <div className={`h-full ${isMobile ? 'flex-1 min-w-0' : 'flex-shrink-0'}`} style={{ width: isMobile ? 'calc(100vw - 72px)' : sidebarWidth, minWidth: isMobile ? 0 : sidebarWidth, maxWidth: isMobile ? 'calc(100vw - 72px)' : sidebarWidth }}>
                    <div className="h-full">
                      <HomeSidebar
                        selected={selectedDM}
                        onSelect={setSelectedDM}
                        onOpenSettings={() => setIsSettingsOpen(true)}
                      />
                    </div>
                  </div>
                  {/* Main area: hidden in mobile (DM opens fullscreen via DMChannel), visible in desktop */}
                  <div className="hidden lg:flex-1 lg:min-w-0 lg:flex lg:flex-col">
                    <HomePage
                      onToggleMusic={() => setIsMusicVisible(!isMusicVisible)}
                      musicActive={isMusicVisible}
                      selectedDM={selectedDM}
                      onOpenDM={handleOpenDM}
                      onCloseDM={handleCloseDM}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex-1 flex min-w-0">
            {isMobile && selectedChannel ? (
              <>
                {/* Mobile: Channel chat open fullscreen */}
                <div className="flex-1 min-w-0 flex">
                  <ChatArea
                    onToggleMusic={() => setIsMusicVisible(!isMusicVisible)}
                    musicActive={isMusicVisible}
                    selectedChannel={selectedChannel}
                    onCloseChannel={() => setSelectedChannel(null)}
                  />
                </div>
              </>
            ) : (
              <>
                {/* Desktop or mobile with channel list */}
                <div className="flex-1 flex min-w-0">
                  {/* Channel sidebar: desktop fixed width, mobile takes remaining space */}
                  <div className={`h-full ${isMobile ? 'flex-1 min-w-0' : 'flex-shrink-0'}`} style={{ width: isMobile ? 'calc(100vw - 72px)' : sidebarWidth, minWidth: isMobile ? 0 : sidebarWidth, maxWidth: isMobile ? 'calc(100vw - 72px)' : sidebarWidth }}>
                    <div className="h-full">
                      <div className="flex-1 min-w-0 h-full">
                        <ChannelSidebar
                          onOpenSettings={() => setIsSettingsOpen(true)}
                          selectedChannel={selectedChannel}
                          onSelectChannel={handleSelectChannel}
                        />
                      </div>
                      <div
                        onPointerDown={startResize}
                        className="hidden md:flex w-1.5 h-full cursor-col-resize items-center justify-center group/rz flex-shrink-0"
                        style={{ touchAction: 'none' }}
                      >
                        <div className="w-[3px] h-full bg-transparent group-hover/rz:bg-[#5865F2]/60 group-active/rz:bg-[#5865F2] transition-colors duration-150"></div>
                      </div>
                    </div>
                  </div>
                  {/* Main Area */}
                  <div className="flex-1 min-w-0 flex">
                    <ChatArea
                      onToggleMusic={() => setIsMusicVisible(!isMusicVisible)}
                      musicActive={isMusicVisible}
                      selectedChannel={selectedChannelName}
                      onCloseChannel={handleCloseChannel}
                    />
                  </div>
                  <div
                    className={`${
                      showMembersList ? 'translate-x-0' : 'translate-x-full'
                    } lg:translate-x-0 transition-transform duration-300 absolute lg:relative z-20 h-full right-0`}
                  >
                    <MembersList />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* User Panel - Desktop: bottom bar spanning server + channel; Mobile: centered bottom bar */}
        <UserPanel
          onOpenSettings={() => setIsSettingsOpen(true)}
          width={72 + sidebarWidth}
        />
      </div>

      {/* Music Player */}
      {isMusicVisible && <MusicPlayer />}

      {/* Settings Overlay */}
      <SettingsOverlay
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        theme={theme}
        onThemeChange={setTheme}
      />

      {/* Loading Screen */}
      {isLoading && <LoadingScreen />}
    </div>
  );
}
