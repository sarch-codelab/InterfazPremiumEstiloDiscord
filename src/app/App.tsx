import { useState } from 'react';
import { ServerSidebar } from './components/ServerSidebar';
import { ChannelSidebar } from './components/ChannelSidebar';
import { ChatArea } from './components/ChatArea';
import { MembersList } from './components/MembersList';
import { MusicPlayer } from './components/MusicPlayer';
import { SettingsOverlay } from './components/SettingsOverlay';
import { Menu, Users, Hash } from 'lucide-react';

export default function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showServerSidebar, setShowServerSidebar] = useState(false);
  const [showChannelSidebar, setShowChannelSidebar] = useState(false);
  const [showMembersList, setShowMembersList] = useState(false);

  return (
    <div className="size-full flex flex-col bg-[#0D0D0D] font-['Inter',sans-serif] overflow-hidden">
      {/* Mobile Menu Button */}
      <div className="lg:hidden h-12 px-4 flex items-center gap-3 bg-[#1A1A1A] border-b border-white/5">
        <button
          onClick={() => setShowServerSidebar(!showServerSidebar)}
          className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200"
        >
          <Menu className="w-5 h-5 text-[#EDEDED]" />
        </button>
        <button
          onClick={() => setShowChannelSidebar(!showChannelSidebar)}
          className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200"
        >
          <Hash className="w-5 h-5 text-[#EDEDED]" />
        </button>
        <div className="flex-1"></div>
        <button
          onClick={() => setShowMembersList(!showMembersList)}
          className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200"
        >
          <Users className="w-5 h-5 text-[#EDEDED]" />
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Server Navigation Sidebar */}
        <div
          className={`${
            showServerSidebar ? 'translate-x-0' : '-translate-x-full'
          } lg:translate-x-0 transition-transform duration-300 absolute lg:relative z-30 h-full`}
        >
          <ServerSidebar />
        </div>

        {/* Channel Sidebar */}
        <div
          className={`${
            showChannelSidebar ? 'translate-x-0' : '-translate-x-full'
          } lg:translate-x-0 transition-transform duration-300 absolute lg:relative z-20 h-full ${
            showServerSidebar ? 'ml-[72px] lg:ml-0' : 'ml-0'
          }`}
        >
          <ChannelSidebar onOpenSettings={() => setIsSettingsOpen(true)} />
        </div>

        {/* Chat Area */}
        <div className="flex-1 min-w-0">
          <ChatArea />
        </div>

        {/* Members List */}
        <div
          className={`${
            showMembersList ? 'translate-x-0' : 'translate-x-full'
          } lg:translate-x-0 transition-transform duration-300 absolute lg:relative z-20 h-full right-0`}
        >
          <MembersList />
        </div>

        {/* Overlay for mobile when sidebars are open */}
        {(showServerSidebar || showChannelSidebar || showMembersList) && (
          <div
            className="lg:hidden absolute inset-0 bg-black/60 backdrop-blur-sm z-10"
            onClick={() => {
              setShowServerSidebar(false);
              setShowChannelSidebar(false);
              setShowMembersList(false);
            }}
          ></div>
        )}
      </div>

      {/* Music Player */}
      <MusicPlayer />

      {/* Settings Overlay */}
      <SettingsOverlay isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </div>
  );
}