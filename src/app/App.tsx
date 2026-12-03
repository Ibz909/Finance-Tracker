import { RouterProvider } from 'react-router';
import { DataModeProvider } from '../context/DataModeProvider';
import { ReportingMonthProvider } from '../context/ReportingMonthProvider';
import { ThemeProvider } from '../context/ThemeProvider';
import { ToastProvider } from '../context/ToastProvider';
import { TransactionDialogProvider } from '../context/TransactionDialogProvider';
import { router } from './router';

export function App() {
  return (
    <ThemeProvider>
      {/* Outside the data, so a toast survives switching between your data and the demo. */}
      <ToastProvider>
        <DataModeProvider>
          <TransactionDialogProvider>
            <ReportingMonthProvider>
              <RouterProvider router={router} />
            </ReportingMonthProvider>
          </TransactionDialogProvider>
        </DataModeProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
