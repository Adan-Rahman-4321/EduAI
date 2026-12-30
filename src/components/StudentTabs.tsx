"use client";

import { useState, useEffect, useCallback } from "react";
import { Home, Brain, BookOpen, Award, Library, Calendar } from "lucide-react";
import StudentDashboard from "./dashboards/StudentDashboard";
import AITutorChat from "./AITutorChat";
import SmartQuizGenerator from "./SmartQuizGenerator";
import FlashcardsViewer from "./FlashcardsViewer";
import DigitalLibrary from "./DigitalLibrary";
import AINotesGenerator from "./AINotesGenerator";

interface StudentTabsProps {
  language: "EN" | "UR";
  activeSection?: string;
}

export default function StudentTabs({ language, activeSection }: StudentTabsProps) {
  const [activeTab, setActiveTab] = useState(activeSection || "dashboard");
  // Incrementing this key forces StudentDashboard to re-fetch data
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);

  // Sync with Sidebar navigation (hash changes)
  useEffect(() => {
    if (activeSection) setActiveTab(activeSection);
  }, [activeSection]);

  // When user navigates back to dashboard tab, bump the key so it re-fetches
  const handleTabChange = useCallback((tabId: string) => {
    setActiveTab(tabId);
    if (tabId === "dashboard") {
      setDashboardRefreshKey(k => k + 1);
    }
  }, []);

  // Called by SmartQuizGenerator when a quiz is fully submitted
  const handleQuizComplete = useCallback(() => {
    setDashboardRefreshKey(k => k + 1);
  }, []);

  const tabs = [
    { id: "dashboard",  label: "Dashboard",   icon: Home },
    { id: "tutor",      label: "AI Tutor",     icon: Brain },
    { id: "quiz",       label: "Smart Quiz",   icon: BookOpen },
    { id: "flashcards", label: "Flashcards",   icon: Award },
    { id: "library",    label: "Library",      icon: Library },
    { id: "planner",    label: "Notes",        icon: Calendar },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Tab Navigation */}
      <div className="hidden md:flex gap-2 mb-6 p-2 bg-slate-900/50 rounded-xl border border-slate-700/50 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? "bg-sky-500 text-white shadow-lg shadow-sky-500/30"
                  : "text-slate-400 hover:text-white hover:bg-slate-800"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "dashboard"  && <StudentDashboard  language={language} refreshKey={dashboardRefreshKey} />}
        {activeTab === "tutor"      && <AITutorChat        language={language} />}
        {activeTab === "quiz"       && <SmartQuizGenerator language={language} onQuizComplete={handleQuizComplete} />}
        {activeTab === "flashcards" && <FlashcardsViewer   language={language} />}
        {activeTab === "library"    && <DigitalLibrary     language={language} />}
        {activeTab === "planner"    && <AINotesGenerator   language={language} />}
      </div>
    </div>
  );
}
