import { useState } from 'react';
import { X, User, Bell, Shield, Palette, Keyboard, MessageSquare, Check } from 'lucide-react';

interface SettingsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  theme: string;
  onThemeChange: (theme: string) => void;
}

const settingsCategories = [
  { icon: User, label: 'Mi Cuenta' },
  { icon: Bell, label: 'Notificaciones' },
  { icon: Shield, label: 'Privacidad' },
  { icon: Palette, label: 'Apariencia' },
  { icon: Keyboard, label: 'Atajos' },
  { icon: MessageSquare, label: 'Texto y Chat' },
];

const themeOptions = [
  {
    id: 'default',
    name: 'Predeterminado',
    description: 'El tema oscuro actual de la app',
    swatches: ['#0d0d0d', '#1a1a1a', '#2b2b2b'],
  },
  {
    id: 'deep',
    name: 'Negro profundo',
    description: 'Negro puro con contraste mínimo',
    swatches: ['#000000', '#0a0a0a', '#151515'],
  },
  {
    id: 'gray',
    name: 'Gris oscuro',
    description: 'Tonos grises estilo Discord',
    swatches: ['#202225', '#2b2d31', '#383a40'],
  },
];

export function SettingsOverlay({ isOpen, onClose, theme, onThemeChange }: SettingsOverlayProps) {
  const [activeCategory, setActiveCategory] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (value: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setter(reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (!isOpen) return null;

  const renderContent = () => {
    if (activeCategory === 3) {
      return (
        <div className="max-w-2xl space-y-6">
          {/* Theme Selection */}
          <div className="bg-(--app-bg-2)/50 backdrop-blur-sm rounded-xl p-6 border border-white/5">
            <h3 className="font-semibold text-(--app-text) mb-1">Tema de la aplicación</h3>
            <p className="text-sm text-(--app-text)/60 mb-4">
              Elige el estilo de color de toda la interfaz.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {themeOptions.map((option) => {
                const selected = theme === option.id;
                return (
                  <button
                    key={option.id}
                    onClick={() => onThemeChange(option.id)}
                    className={`relative text-left rounded-xl border p-4 transition-all duration-200 ${
                      selected
                        ? 'border-[#5865F2] bg-(--app-bg-2) shadow-lg shadow-[#5865F2]/20'
                        : 'border-white/10 bg-(--app-bg-2)/50 hover:border-[#5865F2]/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-3">
                      {option.swatches.map((c) => (
                        <div
                          key={c}
                          className="w-6 h-6 rounded-full border border-white/10"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <div className="text-sm font-semibold text-(--app-text) mb-0.5">{option.name}</div>
                    <div className="text-xs text-(--app-text)/60 leading-snug">{option.description}</div>
                    {selected && (
                      <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[#5865F2] flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 text-white" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              onClick={onClose}
              className="px-6 py-2.5 bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text) font-medium rounded-lg transition-all duration-200"
            >
              Cancelar
            </button>
            <button
              onClick={onClose}
              className="px-6 py-2.5 bg-[#3BA55D] hover:bg-[#2D8049] text-white font-medium rounded-lg transition-all duration-200 shadow-lg shadow-[#3BA55D]/30 hover:shadow-[#3BA55D]/50"
            >
              Hecho
            </button>
          </div>
        </div>
      );
    }

    if (activeCategory === 0) {
      return (
        <div className="max-w-2xl space-y-6">
          {/* Profile Section */}
          <div className="bg-(--app-bg-2)/50 backdrop-blur-sm rounded-xl border border-white/5 overflow-hidden">
            {/* Banner */}
            <div className="relative h-24 sm:h-32">
              {banner ? (
                <img src={banner} alt="Banner de perfil" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-[#5865F2] via-[#3BA55D] to-[#F0B232] opacity-60"></div>
              )}
              <div className="absolute bottom-2 right-2 flex items-center gap-2">
                <label className="px-3 py-1.5 bg-black/60 hover:bg-black/80 backdrop-blur-sm text-white text-xs font-medium rounded-md cursor-pointer transition-colors">
                  Cambiar banner
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileChange(e, setBanner)}
                  />
                </label>
                {banner && (
                  <button
                    onClick={() => setBanner(null)}
                    className="px-3 py-1.5 bg-black/60 hover:bg-black/80 backdrop-blur-sm text-white text-xs font-medium rounded-md transition-colors"
                  >
                    Eliminar
                  </button>
                )}
              </div>
            </div>

            <div className="p-6">
              <h3 className="font-semibold text-(--app-text) mb-4">Perfil</h3>
              <div className="flex items-center gap-4">
                <div className="relative group cursor-pointer -mt-20">
                  <div className="w-20 h-20 rounded-full bg-(--app-bg-3) ring-4 ring-(--app-bg-2) flex items-center justify-center font-bold text-2xl text-white shadow-lg overflow-hidden">
                    {avatar ? (
                      <img src={avatar} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      'JD'
                    )}
                  </div>
                  <label className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 cursor-pointer">
                    <span className="text-xs text-white font-medium">Cambiar</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileChange(e, setAvatar)}
                    />
                  </label>
                </div>
                <div className="flex-1">
                  <div className="mb-3">
                    <label className="text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide mb-2 block">
                      Nombre de usuario
                    </label>
                    <input
                      type="text"
                      defaultValue="JohnDoe"
                      className="w-full px-4 py-2.5 bg-(--app-bg-1) text-(--app-text) border border-white/5 rounded-lg focus:outline-none focus:border-[#5865F2]/50 focus:shadow-lg focus:shadow-[#5865F2]/20 transition-all duration-200"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide mb-2 block">
                      Etiqueta
                    </label>
                    <input
                      type="text"
                      defaultValue="#1234"
                      className="w-full px-4 py-2.5 bg-(--app-bg-1) text-(--app-text) border border-white/5 rounded-lg focus:outline-none focus:border-[#5865F2]/50 focus:shadow-lg focus:shadow-[#5865F2]/20 transition-all duration-200"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Email Section */}
          <div className="bg-(--app-bg-2)/50 backdrop-blur-sm rounded-xl p-6 border border-white/5">
            <h3 className="font-semibold text-(--app-text) mb-4">Correo Electrónico</h3>
            <input
              type="email"
              defaultValue="johndoe@example.com"
              className="w-full px-4 py-2.5 bg-(--app-bg-1) text-(--app-text) border border-white/5 rounded-lg focus:outline-none focus:border-[#5865F2]/50 focus:shadow-lg focus:shadow-[#5865F2]/20 transition-all duration-200"
            />
          </div>

          {/* Password Section */}
          <div className="bg-(--app-bg-2)/50 backdrop-blur-sm rounded-xl p-6 border border-white/5">
            <h3 className="font-semibold text-(--app-text) mb-4">Contraseña</h3>
            <button className="px-4 py-2.5 bg-[#5865F2] hover:bg-[#4752C4] text-white font-medium rounded-lg transition-all duration-200 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50">
              Cambiar Contraseña
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              onClick={onClose}
              className="px-6 py-2.5 bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text) font-medium rounded-lg transition-all duration-200"
            >
              Cancelar
            </button>
            <button className="px-6 py-2.5 bg-[#3BA55D] hover:bg-[#2D8049] text-white font-medium rounded-lg transition-all duration-200 shadow-lg shadow-[#3BA55D]/30 hover:shadow-[#3BA55D]/50">
              Guardar Cambios
            </button>
          </div>
        </div>
      );
    }

    const category = settingsCategories[activeCategory];
    return (
      <div className="max-w-2xl">
        <div className="bg-(--app-bg-2)/50 backdrop-blur-sm rounded-xl p-6 border border-white/5">
          <h3 className="font-semibold text-(--app-text) mb-2">{category.label}</h3>
          <p className="text-sm text-(--app-text)/60">
            Esta sección aún no tiene configuraciones disponibles.
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-5xl h-[92vh] sm:h-[85vh] bg-(--app-bg-1)/95 backdrop-blur-2xl rounded-t-2xl sm:rounded-2xl shadow-2xl border border-white/10 flex overflow-hidden animate-in zoom-in-95 duration-300">
        {/* Sidebar */}
        <div className="hidden sm:block w-64 bg-(--app-bg-2)/80 backdrop-blur-sm p-4 border-r border-white/5 flex-shrink-0">
          <div className="mb-6">
            <h3 className="text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide mb-3">
              Configuración
            </h3>
            <div className="space-y-1">
              {settingsCategories.map((category, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveCategory(idx)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ${
                    activeCategory === idx
                      ? 'bg-(--app-bg-3)/80 text-white shadow-lg shadow-[#5865F2]/10'
                      : 'text-(--app-text)/60 hover:bg-(--app-bg-3)/50 hover:text-(--app-text)'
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
        <div className="flex-1 flex flex-col min-w-0">
          {/* Mobile Category Tabs */}
          <div className="sm:hidden flex gap-2 overflow-x-auto px-4 py-3 border-b border-white/5 bg-(--app-bg-2)/80">
            {settingsCategories.map((category, idx) => (
              <button
                key={idx}
                onClick={() => setActiveCategory(idx)}
                className={`flex-shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-all duration-200 ${
                  activeCategory === idx
                    ? 'bg-(--app-bg-3)/80 text-white'
                    : 'text-(--app-text)/60 bg-(--app-bg-2)/50'
                }`}
              >
                <category.icon className="w-4 h-4" />
                {category.label}
              </button>
            ))}
          </div>

          {/* Header */}
          <div className="h-14 px-4 sm:px-6 flex items-center justify-between border-b border-white/5 bg-(--app-bg-1)/50 backdrop-blur-sm">
            <h2 className="font-bold text-(--app-text)">{settingsCategories[activeCategory].label}</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group"
            >
              <X className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
            </button>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 scrollbar-thin scrollbar-thumb-(--app-bg-3) scrollbar-track-transparent">
            {renderContent()}
          </div>
        </div>
      </div>
    </div>
  );
}
