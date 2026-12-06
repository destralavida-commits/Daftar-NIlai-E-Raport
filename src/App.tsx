/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { AppDataProvider, useAppData } from './context/AppDataContext';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { ClassesStudentsView } from './components/ClassesStudentsView';
import { MasterTpView } from './components/MasterTpView';
import { GradeInputView } from './components/GradeInputView';
import { GradeAnalysisView } from './components/GradeAnalysisView';
import { ExportReportsView } from './components/ExportReportsView';

const AppContent: React.FC = () => {
  const { loading, activeMenu } = useAppData();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="rounded-2xl bg-white border border-slate-200 px-8 py-6 text-center space-y-2 shadow-sm">
          <div className="h-8 w-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-800">Memuat E-NILAI TP...</p>
          <p className="text-xs text-slate-500">Menyiapkan database lokal IndexedDB</p>
        </div>
      </div>
    );
  }

  return (
    <Layout>
      {activeMenu === 'dashboard' && <DashboardView />}
      {activeMenu === 'classes-students' && <ClassesStudentsView />}
      {activeMenu === 'master-tp' && <MasterTpView />}
      {activeMenu === 'grade-input' && <GradeInputView />}
      {activeMenu === 'grade-analysis' && <GradeAnalysisView />}
      {activeMenu === 'export-reports' && <ExportReportsView />}
    </Layout>
  );
};

export default function App() {
  return (
    <AppDataProvider>
      <AppContent />
    </AppDataProvider>
  );
}
