---
title: "작은 서비스를 EC2에서 AWS 서버리스로 옮긴 기록"
slug: 'ec2-to-serverless'
date: "2026-12-31"
category: "AWS"
description: "Vue 정적 앱과 점자 변환 API를 EC2에서 CloudFront, S3, API Gateway, Lambda로 옮기고 AWS 계정까지 이전하면서 정한 전환 순서."
---

작은 접근성 도구를 AWS에서 운영하고 있었다. 프런트엔드는 Vue 정적 앱이고, 백엔드는 liblouis로 UEB Grade 1·2 점자를 변환하는 Node.js API다. 트래픽이 많지 않은데도 EC2는 계속 실행돼야 했고, AWS 계정도 새 계정으로 옮겨야 했다.

목표는 세 가지였다.

- 기존 도메인을 유지한다.
- EC2 고정비를 없애고 요청 기반 비용 구조로 바꾼다.
- 새 계정의 AWS 리소스를 Terraform으로 다시 만들 수 있게 한다.

구현은 AI 코딩 도구와 함께 했다. 이 글에는 그 과정에서 내가 내린 결정과 직접 확인한 것을 적는다.

## S3와 Lambda 중 하나를 고르는 문제가 아니었다

처음에 가장 헷갈리기 쉬운 부분은 "Lambda가 아니라 S3를 쓰는가"였다. 실제로는 두 서비스가 맡는 역할이 다르다.

- S3: Vue 빌드 결과인 HTML, CSS, JavaScript 저장
- CloudFront: 정적 파일 캐시, TLS, custom domain, `/api/*` 라우팅
- API Gateway: HTTP API와 요청 제한
- Lambda: liblouis 번역 실행

```text
Custom domain
  -> CloudFront
       /*      -> private S3
       /api/*  -> API Gateway -> Lambda
```

정적 파일을 Lambda가 매번 읽어 응답할 이유가 없고, 번역 로직을 S3가 실행할 수도 없다. 둘을 역할에 맞게 조합하는 것이 답이었다.

## 리전은 개발자가 아니라 사용자를 기준으로 골랐다

개발자는 서울에 있지만 주 사용자는 미국 서부에 있다. 그래서 origin은 `us-west-2`를 선택했다. 정적 파일은 CloudFront edge에서 캐시되고, 캐시할 수 없는 번역 API도 사용자와 가까운 서부 리전에서 실행된다.

CloudFront용 ACM 인증서만은 예외다. CloudFront custom domain에 연결하는 인증서는 애플리케이션 리전과 무관하게 `us-east-1`에서 발급해야 한다.

## Lambda에 맞게 백엔드를 분리했다

기존 Node.js 서버를 통째로 새로 작성하지 않았다. 번역 코어를 HTTP 런타임에서 분리해 Express 서버와 Lambda handler가 함께 사용하게 했다.

```text
server/translation.mjs  <- liblouis 번역 코어
server/index.mjs        <- 로컬/Express 실행
lambda/handler.mjs      <- API Gateway payload v2 실행
```

이 구조 덕분에 로컬 개발 방식은 유지하면서 production 실행 환경만 Lambda로 바꿀 수 있었다. 배포할 때는 새 Lambda version을 먼저 직접 호출해 번역을 확인한 뒤 `live` alias를 옮긴다.

## 배포 인증도 장기 키 없이 바꿨다

GitHub Actions가 AWS access key를 보관하는 방식 대신, OIDC로 필요한 역할을 잠시 맡는 방식으로 바꿨다. 프런트엔드, 백엔드, Terraform 인프라 workflow를 실제로 검증한 뒤 기존 access key와 EC2 배포용 Secrets를 제거했다. 이제 저장소에 장기 AWS 자격 증명을 두지 않고도 배포할 수 있다.

## Terraform은 생성보다 전환 순서를 표현하는 데 더 중요했다

새 계정에 리소스를 만드는 것만으로는 custom domain이 옮겨 가지 않는다. 이전 CloudFront distribution이 같은 alias를 잡고 있으면 새 distribution에 같은 hostname을 붙일 수 없다.

그래서 Terraform에 도메인 단계를 뒀다.

```hcl
domain_mode = "none"   # 인증서 검증과 임시 URL 테스트. 검증 뒤 "exact"로 바꿔 다시 적용한다
```

긴 무중단 전환이 필요하면 `wildcard`, `transition` 단계를 쓸 수 있게 했지만, 이번에는 짧은 중단을 허용하고 아래 순서로 진행했다.

1. `none` 상태로 새 스택 생성
2. DNS 검증으로 ACM 인증서 발급
3. 임시 CloudFront URL에서 UI와 API 확인
4. 기존 CloudFront의 alias 제거
5. DNS CNAME을 새 CloudFront로 변경
6. 새 Terraform stack을 `exact`로 적용
7. 공개 도메인에서 다시 검증

## 비용을 줄이려고 고른 것들

- 상시 실행 EC2 제거
- NAT Gateway와 Load Balancer 미사용
- Lambda provisioned concurrency 미사용
- API Gateway 요청 제한 설정
- Lambda timeout과 입력 길이 제한
- CloudWatch 로그 7일 보존
- private S3와 CloudFront 캐시 사용
- Route 53으로 DNS를 옮기지 않고 기존 DNS 유지
- 월 예산 구성과 비용 알림 수신 확인

트래픽이 낮아 대부분 무료 사용량 안에 들어올 것으로 예상하지만, 무료 구간의 조건과 기간은 서비스마다 다르다. 그래서 추정하지 않고 월 예산과 알림으로 실제 청구를 본다. 전환 전후의 절감률은 아직 측정하지 않았다.

## 검증은 DNS 변경 전후 두 번 했다

배포 성공 메시지만으로 완료 처리하지 않았다.

- 공개 페이지 HTTP 200
- health API가 돌려주는 점자 표준과 liblouis 버전
- 실제 단어의 Grade 1·2 변환 결과
- 프런트엔드 자동 테스트와 production build
- Lambda handler의 성공·오류 경로 테스트
- Terraform format check
- GitHub Actions OIDC 기반 프런트엔드, 백엔드, 인프라 배포

검사 이력은 브라우저의 IndexedDB에 저장되고, IndexedDB는 웹 출처(scheme과 host) 기준으로 나뉜다. 같은 도메인을 유지한 덕분에 사용자 로컬 데이터를 옮기는 일이 없었다.

## 기존 계정을 닫기 전에 확인한 것

CloudFront, S3, EC2만 지운다고 끝나지 않는다. 사용했던 모든 리전의 EBS, AMI, key pair, security group, IAM profile과 role, ACM, 로그, 데이터베이스, container registry, queue, secret, 비용 알림을 확인했다. Savings Plans, Reserved Instances, Marketplace 계약도 따로 확인했다.

직접 만든 리소스를 정리한 뒤 계정을 폐쇄했다. 폐쇄 직후 서비스 접근은 중단되고, 90일 동안은 Support를 통한 복구만 가능하다. 그 뒤 계정과 남은 데이터가 영구 삭제된다.

## 배운 점

1. 서버리스 전환은 서버를 Lambda로 바꾸는 작업이 아니라 정적·동적 책임을 나누는 작업이다.
2. 리전은 개발자의 위치가 아니라 사용자의 네트워크 경로를 기준으로 정한다.
3. custom domain 이전에서 어려운 부분은 DNS보다 CloudFront alias 소유권이다.
4. Terraform에는 최종 모양뿐 아니라 안전한 전환 단계도 표현해야 한다.
5. 계정 폐쇄는 리소스 삭제, 약정 확인, 최종 청구 확인까지 포함하는 운영 작업이다.

서비스는 [braille.aaconsultant.org](https://braille.aaconsultant.org)에서 볼 수 있고, 코드는 [프런트엔드](https://github.com/yanapang/braille-fe)와 [백엔드](https://github.com/yanapang/braille-be) 저장소에 있다.
