// CoverNotice.jsx — on an advising student's Home page while their advisor is away
// Sprint 3 extra feature: advisor cover (Member 3)
//
// Shows who covers them, for whom and until when. The reason for the absence stays private.

import { useEffect, useState } from 'react';
import { formatDate } from '../constants';
import { getStudentCover } from '../services/coverApi';

export default function CoverNotice() {
  const [cover, setCover] = useState(null);
  useEffect(() => {
    getStudentCover()
      .then((d) => setCover(d.cover))
      .catch(() => setCover(null));
  }, []);
  if (!cover) return null;
  return (
    <div className="alert alert-info" role="status">
      <div>
        <strong>{cover.originalAdvisor.fullName} is away{cover.until ? ` until ${formatDate(cover.until)}` : ''}.</strong>{' '}
        {cover.coveringAdvisor.fullName} ({cover.coveringAdvisor.email}) is your advisor meanwhile. You will be told when{' '}
        {cover.originalAdvisor.fullName} is back.
      </div>
    </div>
  );
}
