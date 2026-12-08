import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Member } from './constants';

/** Danh sách thành viên BTBD đang hoạt động (để giao việc @) */
export function useMembers() {
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => {
    supabase.from('profiles').select('id,full_name,email').eq('active', true)
      .then(({ data }) => setMembers(((data ?? []) as Member[]).sort((a, b) =>
        (a.full_name || a.email).localeCompare(b.full_name || b.email, 'vi'))));
  }, []);
  return members;
}
