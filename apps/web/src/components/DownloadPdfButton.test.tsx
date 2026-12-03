import {fireEvent,render,screen} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {DownloadPdfButton} from './DownloadPdfButton';
import type {ReportRecord} from '@/lib/report-store/types';
it('shows a retryable message when the download network request fails',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new TypeError('fetch failed')));
 render(<DownloadPdfButton token="qa" report={{token:'qa'} as ReportRecord}/>);
 fireEvent.click(screen.getByRole('button',{name:'Download PDF report'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('PDF download failed');
 expect(screen.getByRole('button')).toBeEnabled();vi.unstubAllGlobals();
});
