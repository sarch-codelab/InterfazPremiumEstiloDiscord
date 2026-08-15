import { X, User, Bell, Shield, Palette, Keyboard, MessageSquare } from 'lucide-react';

interface SettingsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsOverlay({ isOpen, onClose }: SettingsOverlayProps) {
  if (!isOpen) return null;

  const settingsCategories = [
    { icon: User, label: 'Mi Cuenta', active: true },
    { icon: Bell, label: 'Notificaciones', active: false },
    { icon: Shield, label: 'Privacidad', active: false },
    { icon: Palette, label: 'Apariencia', active: false },
    { icon: Keyboard, label: 'Atajos', active: false },
    { icon: MessageSquare, label: 'Texto y Chat', active: false },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-5xl h-[85vh] bg-[#0D0D0D]/95 backdrop-blur-2xl rounded-2xl shadow-2xl border border-white/10 flex overflow-hidden animate-in zoom-in-95 duration-300">
        {/* Sidebar */}
        <div className="w-64 bg-[#1A1A1A]/80 backdrop-blur-sm p-4 border-r border-white/5">
          <div className="mb-6">
            <h3 className="text-xs font-semibold text-[#EDEDED]/60 uppercase tracking-wide mb-3">
              Configuración
            </h3>
            <div className="space-y-1">
              {settingsCategories.map((category, idx) => (
                <button
                  key={idx}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ${
                    category.active
                      ? 'bg-[#2B2B2B]/80 text-white shadow-lg shadow-[#5865F2]/10'
                      : 'text-[#EDEDED]/60 hover:bg-[#2B2B2B]/50 hover:text-[#EDEDED]'
                  }`}
                >
                  <category.icon className="w-4 h-4" />
                  <span className="text-sm font-medium">{category.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 flex flex-col">
          {/* Header */}
          <div className="h-14 px-6 flex items-center justify-between border-b border-white/5 bg-[#0D0D0D]/50 backdrop-blur-sm">
            <h2 className="font-bold text-[#EDEDED]">Mi Cuenta</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group"
            >
              <X className="w-5 h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
            </button>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-[#2B2B2B] scrollbar-track-transparent">
            <div className="max-w-2xl space-y-6">
              {/* Profile Section */}
              <div className="bg-[#1A1A1A]/50 backdrop-blur-sm rounded-xl p-6 border border-white/5">
                <h3 className="font-semibold text-[#EDEDED] mb-4">Perfil</h3>
                <div className="flex items-center gap-4 mb-4">
                  <div className="relative group cursor-pointer">
                    <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-[#5865F2]/30">
                      JD
                    </div>
                    <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      <span className="text-xs text-white font-medium">Cambiar</span>
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="mb-3">
                      <label className="text-xs font-semibold text-[#EDEDED]/60 uppercase tracking-wide mb-2 block">
                        Nombre de usuario
                      </label>
                      <input
                        type="text"
                        defaultValue="JohnDoe"
                        className="w-full px-4 py-2.5 bg-[#0D0D0D] text-[#EDEDED] border border-white/5 rounded-lg focus:outline-none focus:border-[#5865F2]/50 focus:shadow-lg focus:shadow-[#5865F2]/20 transition-all duration-200"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[#EDEDED]/60 uppercase tracking-wide mb-2 block">
                        Etiqueta
                      </label>
                      <input
                        type="text"
                        defaultValue="#1234"
                        className="w-full px-4 py-2.5 bg-[#0D0D0D] text-[#EDEDED] border border-white/5 rounded-lg focus:outline-none focus:border-[#5865F2]/50 focus:shadow-lg focus:shadow-[#5865F2]/20 transition-all duration-200"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Email Section */}
              <div className="bg-[#1A1A1A]/50 backdrop-blur-sm rounded-xl p-6 border border-white/5">
                <h3 className="font-semibold text-[#EDEDED] mb-4">Correo Electrónico</h3>
                <input
                  type="email"
                  defaultValue="johndoe@example.com"
                  className="w-full px-4 py-2.5 bg-[#0D0D0D] text-[#EDEDED] border border-white/5 rounded-lg focus:outline-none focus:border-[#5865F2]/50 focus:shadow-lg focus:shadow-[#5865F2]/20 transition-all duration-200"
                />
              </div>

              {/* Password Section */}
              <div className="bg-[#1A1A1A]/50 backdrop-blur-sm rounded-xl p-6 border border-white/5">
                <h3 className="font-semibold text-[#EDEDED] mb-4">Contraseña</h3>
                <button className="px-4 py-2.5 bg-[#5865F2] hover:bg-[#4752C4] text-white font-medium rounded-lg transition-all duration-200 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50">
                  Cambiar Contraseña
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 bg-[#2B2B2B] hover:bg-[#3A3A3A] text-[#EDEDED] font-medium rounded-lg transition-all duration-200"
                >
                  Cancelar
                </button>
                <button className="px-6 py-2.5 bg-[#3BA55D] hover:bg-[#2D8049] text-white font-medium rounded-lg transition-all duration-200 shadow-lg shadow-[#3BA55D]/30 hover:shadow-[#3BA55D]/50">
                  Guardar Cambios
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
