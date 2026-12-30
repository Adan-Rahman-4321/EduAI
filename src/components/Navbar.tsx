import { Bot, Bell, Settings, Menu, LogOut, User, CheckCircle2, X, Mail, Shield } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebase/config";
import { signOut, onAuthStateChanged } from "firebase/auth";
import { useUserProfile } from "@/hooks/useUserProfile";

interface NavbarProps {
  onMenuToggle?: () => void;
  language: "EN" | "UR";
  setLanguage: (lang: "EN" | "UR") => void;
}

export default function Navbar({ onMenuToggle, language, setLanguage }: NavbarProps) {
  const router = useRouter();
  
  // Dropdown states
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  // Settings toggle states
  const [darkMode, setDarkMode] = useState(true);
  const [aiVoice, setAiVoice] = useState(false);

  // Refs for click-outside detection
  const profileRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  
  // User state from Firebase + Supabase profile
  const { profile } = useUserProfile();
  const [userName, setUserName] = useState("Guest");
  const [userInitials, setUserInitials] = useState("GU");
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        // Use Supabase profile name if available, otherwise Firebase display name
        const name = profile?.full_name || user.displayName || user.email?.split("@")[0] || "User";
        setUserName(name);
        const initials = name
          .split(" ")
          .map((n: string) => n[0])
          .join("")
          .substring(0, 2)
          .toUpperCase();
        setUserInitials(initials || "US");
        setUserEmail(user.email || "");
      } else {
        setUserName("Guest User");
        setUserInitials("GU");
        setUserEmail("");
      }
    });
    return () => unsubscribe();
  }, [profile]);

  // Click-outside handler for profile and notifications dropdowns
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfile(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn("Firebase logout error:", e);
    }
    router.push("/auth");
  };

  return (
    <nav className="glass-panel sticky top-0 z-50 px-4 py-3 sm:px-6 lg:px-8 border-b border-slate-700/50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button 
            onClick={onMenuToggle}
            className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800 focus:outline-none transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-500 flex items-center justify-center neon-border-blue">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-sky-400 to-blue-500">
              EduAI
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex items-center bg-slate-800/50 rounded-full p-1 border border-slate-700/50">
            <button
              onClick={() => setLanguage("EN")}
              className={`px-3 py-1 rounded-full text-xs sm:text-sm font-medium transition-colors ${
                language === "EN" ? "bg-sky-500 text-white neon-border-blue" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              EN
            </button>
            <button
              onClick={() => setLanguage("UR")}
              className={`px-3 py-1 rounded-full text-xs sm:text-sm font-medium transition-colors font-urdu ${
                language === "UR" ? "bg-sky-500 text-white neon-border-blue" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              اردو
            </button>
          </div>

          {/* Notifications Dropdown */}
          <div className="relative" ref={notificationsRef}>
            <button 
              onClick={() => { setShowNotifications(!showNotifications); setShowProfile(false); }}
              className="p-2 text-slate-400 hover:text-sky-400 transition-colors relative"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full animate-pulse-slow"></span>
            </button>
            
            {showNotifications && (
              <div className="absolute right-0 mt-2 w-72 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl overflow-hidden z-50 animate-in slide-in-from-top-2">
                <div className="px-4 py-3 border-b border-slate-700 bg-slate-800/80">
                  <h4 className="text-sm font-bold text-white">Notifications</h4>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <div className="p-4 border-b border-slate-700/50 hover:bg-slate-700/50 transition-colors flex gap-3">
                    <div className="mt-0.5"><Bot className="w-4 h-4 text-sky-400" /></div>
                    <div>
                      <p className="text-sm text-slate-200">New AI assignment recommendations are ready.</p>
                      <p className="text-xs text-slate-400 mt-1">2 mins ago</p>
                    </div>
                  </div>
                  <div className="p-4 hover:bg-slate-700/50 transition-colors flex gap-3">
                    <div className="mt-0.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /></div>
                    <div>
                      <p className="text-sm text-slate-200">Syllabus processed successfully.</p>
                      <p className="text-xs text-slate-400 mt-1">1 hour ago</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          
          <button 
            onClick={() => setShowSettings(true)}
            className="p-2 text-slate-400 hover:text-sky-400 transition-colors hidden sm:block"
          >
            <Settings className="w-5 h-5" />
          </button>

          {/* Profile Dropdown */}
          <div className="relative hidden sm:block" ref={profileRef}>
            <div 
              onClick={() => { setShowProfile(!showProfile); setShowNotifications(false); }}
              className="w-8 h-8 rounded-full bg-slate-700 border-2 border-slate-600 overflow-hidden cursor-pointer hover:border-sky-400 transition-colors flex items-center justify-center text-xs font-bold text-white"
            >
              {userInitials}
            </div>
            
            {showProfile && (
              <div className="absolute right-0 mt-2 w-56 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl overflow-hidden z-50 animate-in slide-in-from-top-2">
                <div className="px-4 py-3 border-b border-slate-700 bg-slate-800/80">
                  <p className="text-sm font-bold text-white">{userName}</p>
                  <p className="text-xs text-slate-400 truncate">{userEmail || auth.currentUser?.email || 'No email'}</p>
                </div>
                <div className="p-2">
                  <button
                    onClick={() => { setShowProfile(false); setShowProfileModal(true); }}
                    className="w-full text-left px-3 py-2 text-sm text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-2"
                  >
                    <User className="w-4 h-4" /> View Profile
                  </button>
                  <button 
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors flex items-center gap-2 mt-1"
                  >
                    <LogOut className="w-4 h-4" /> Log out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={(e) => { if (e.target === e.currentTarget) setShowSettings(false); }}
        >
          <div className="bg-slate-900 border border-slate-700/50 rounded-2xl w-full max-w-md shadow-2xl relative animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            {/* Header - fixed */}
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-slate-700/50 shrink-0">
              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-sky-400" /> Platform Settings
              </h3>
              <button 
                onClick={() => setShowSettings(false)}
                className="p-2 text-slate-400 hover:text-white bg-slate-800/50 hover:bg-slate-700 rounded-full transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable body */}
            <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
              {/* Dark Mode */}
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-medium text-slate-200">Dark Mode</h4>
                  <p className="text-xs text-slate-400">Toggle dark theme</p>
                </div>
                <button
                  onClick={() => setDarkMode(!darkMode)}
                  className={`w-10 h-5 rounded-full relative transition-colors duration-200 focus:outline-none ${darkMode ? 'bg-sky-500' : 'bg-slate-700'}`}
                >
                  <span
                    className={`absolute top-1 w-3 h-3 bg-white rounded-full shadow transition-all duration-200 ${darkMode ? 'right-1' : 'left-1'}`}
                  />
                </button>
              </div>

              {/* AI Tutor Voice */}
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-medium text-slate-200">AI Tutor Voice</h4>
                  <p className="text-xs text-slate-400">Enable voice responses</p>
                </div>
                <button
                  onClick={() => setAiVoice(!aiVoice)}
                  className={`w-10 h-5 rounded-full relative transition-colors duration-200 focus:outline-none ${aiVoice ? 'bg-sky-500' : 'bg-slate-700'}`}
                >
                  <span
                    className={`absolute top-1 w-3 h-3 rounded-full shadow transition-all duration-200 ${aiVoice ? 'bg-white right-1' : 'bg-slate-400 left-1'}`}
                  />
                </button>
              </div>
            </div>

            {/* Footer - fixed */}
            <div className="px-6 pb-6 pt-4 border-t border-slate-700/50 shrink-0">
              <button 
                onClick={() => setShowSettings(false)}
                className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-medium transition-colors"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Profile Modal */}
      {showProfileModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={(e) => { if (e.target === e.currentTarget) setShowProfileModal(false); }}
        >
          <div className="bg-slate-900 border border-slate-700/50 rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden">
            {/* Header */}
            <div className="relative bg-gradient-to-br from-sky-600/30 to-blue-600/20 px-6 pt-6 pb-10 border-b border-slate-700/50">
              <button
                onClick={() => setShowProfileModal(false)}
                className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center text-2xl font-bold text-white shadow-lg shadow-sky-500/30">
                  {userInitials}
                </div>
                <div className="text-center">
                  <h3 className="text-lg font-bold text-white">{userName}</h3>
                  <p className="text-sm text-slate-400 mt-0.5">{userEmail}</p>
                </div>
              </div>
            </div>

            {/* Profile Details */}
            <div className="px-6 py-5 -mt-4">
              <div className="bg-slate-800/60 rounded-xl border border-slate-700/50 divide-y divide-slate-700/50 overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3">
                  <User className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Full Name</p>
                    <p className="text-sm font-medium text-slate-200 truncate">{profile?.full_name || userName}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 px-4 py-3">
                  <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Email</p>
                    <p className="text-sm font-medium text-slate-200 truncate">{userEmail || "—"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 px-4 py-3">
                  <Shield className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Role</p>
                    <p className="text-sm font-medium capitalize text-slate-200">{profile?.role || "student"}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 pb-5 flex gap-3">
              <button
                onClick={() => setShowProfileModal(false)}
                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium transition-colors text-sm border border-slate-700"
              >
                Close
              </button>
              <button
                onClick={async () => { setShowProfileModal(false); await handleLogout(); }}
                className="flex-1 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg font-medium transition-colors text-sm border border-red-500/20 flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" /> Log Out
              </button>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
