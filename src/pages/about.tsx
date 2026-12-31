import NavHeader from '@/pages/components/NavHeader';
import Footer from './components/Footer';
import Image from 'next/image';
import Link from 'next/link';

export default function About() {
  return (
    <div className="min-h-screen bg-gray-50">
      <NavHeader />

      {/* About Hero Section */}
      <section className="about-hero text-center py-5 px-4">
        <div className="container mx-auto">
          <div className="max-w-4xl mx-auto">
            <Image
              src="https://avatars.githubusercontent.com/u/46346904?v=4"
              alt="Yana&apos;s Profile Picture"
              width={150}
              height={150}
              className="profile-image"
            />
            <h1 className="about-hero-title">Hi, I&apos;m Yana</h1>
            <p className="about-hero-subtitle">
              백엔드를 중심으로 화면과 배포까지 직접 만드는 소프트웨어 엔지니어입니다.
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-3 bg-white">
        <div className="container mx-auto py-5 px-4">
          <div className="max-w-3xl mx-auto space-y-5">

            {/* My Journey Section */}
            <div className="mb-5 text-center">
              <h2 className="about-section-title">What I Do</h2>
              <div className="prose lg:prose-xl mx-auto mt-5 text-gray-600">
                <p>
                  기업용 클라우드 제품에서 Kubernetes 기반 CI/CD 플랫폼의 백엔드를 개발하고, 개인 프로젝트는 AI 코딩 도구로 기획부터 AWS 배포까지 진행합니다.
                </p>
                <p>
                  <strong>여러 Pod에 걸친 파이프라인 중단</strong>: Redis로 중단 요청을 공유하고, 실행 제한 시간과 중단 신호의 만료 시간을 연동했습니다.
                </p>
                <p>
                  <strong>외부 조회 실패와 삭제 구분</strong>: Kubernetes 상태 조회가 실패하면 마지막 상태를 유지하고 재시도 간격을 늘려, 조회 실패를 삭제로 오인하지 않게 했습니다.
                </p>
                <p>
                  <strong>Istio 사이드카 환경의 빌드·테스트 결과 판정</strong>: Job에 선언된 작업 컨테이너를 기준으로 판정해, 개발 환경의 테스트 실행 성공률이 14%에서 79%로 올랐습니다.
                </p>
              </div>
            </div>

            {/* My Skills Section */}
            <div className="mb-5 text-center">
              <h2 className="about-section-title">My Skills</h2>
              <div className="skills-grid mt-5">
                <div className="skill-item"><span>📘</span> TypeScript</div>
                <div className="skill-item"><span>💚</span> Vue3</div>
                <div className="skill-item"><span>☕</span> Java</div>
                <div className="skill-item"><span>🌱</span> Spring Boot</div>
                <div className="skill-item"><span>🗃️</span> MariaDB</div>
                <div className="skill-item"><span>🐳</span> Docker</div>
                <div className="skill-item"><span>☸️</span> Kubernetes</div>
                <div className="skill-item"><span>⛵</span> Helm Chart</div>
                <div className="skill-item"><span>🔀</span> Git</div>
                <div className="skill-item"><span>🔷</span> Atlassian</div>
              </div>
            </div>

            {/* CTA Section */}
            <div className="text-center">
              <h2 className="about-section-title">Let&apos;s Connect</h2>
              <p className="prose lg:prose-xl mx-auto mt-5 text-gray-600">
                I&apos;m always open to discussing new projects, creative ideas, or opportunities to be part of an amazing team. Feel free to reach out!
              </p>
              <Link href="/contact" legacyBehavior>
                <a className="btn-primary-about mt-5">Contact Me</a>
              </Link>
            </div>

          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
