import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { MODULE_BY_KEY, type ModuleKey } from '@/lib/permissions';
import { Page } from '@/components/shell';
import { Button, EmptyState } from '@/components/ui';

export function NoAccess({ mod }: { mod: ModuleKey }) {
  return (
    <Page title="Không có quyền" back>
      <EmptyState
        icon={ShieldAlert}
        title="Bạn chưa được cấp quyền"
        text={`Tài khoản này không có quyền mở chức năng thuộc “${MODULE_BY_KEY[mod].name}”. Liên hệ Huna (Quản trị) để được bật quyền.`}
        action={<Link to="/"><Button>Về trang chủ</Button></Link>}
      />
    </Page>
  );
}
