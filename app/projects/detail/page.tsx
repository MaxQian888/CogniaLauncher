'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { ProjectDetailPage } from '@/components/projects/project-detail-page';
import { PageLoadingSkeleton } from '@/components/layout/page-loading-skeleton';
import { Button } from '@/components/ui/button';
import { FolderGit2 } from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';

function ProjectDetailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useLocale();

  const projectPath = searchParams.get('path') ?? '';

  if (!projectPath) {
    return (
      <div className="p-4 md:p-6 flex flex-col items-center justify-center min-h-[60vh] text-center">
        <div className="p-4 bg-muted rounded-full mb-6">
          <FolderGit2 className="h-12 w-12 text-muted-foreground" />
        </div>
        <h2 className="text-xl font-semibold mb-2">
          {t('projects.detail.notSpecified')}
        </h2>
        <p className="text-muted-foreground mb-6">
          {t('projects.detail.notSpecifiedDesc')}
        </p>
        <Button onClick={() => router.push('/projects')}>
          {t('projects.detail.goToProjects')}
        </Button>
      </div>
    );
  }

  return <ProjectDetailPage projectPath={projectPath} />;
}

export default function ProjectDetailRoute() {
  return (
    <Suspense fallback={<PageLoadingSkeleton variant="detail" />}>
      <ProjectDetailContent />
    </Suspense>
  );
}
