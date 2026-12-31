---
title: "예외를 잡아도 트랜잭션은 이미 롤백으로 표시돼 있다"
slug: 'caught-exception-rollback-only'
date: "2026-12-31"
category: "Spring"
description: "트랜잭션 안에서 다른 @Transactional 메서드의 예외를 잡아 대체값을 돌려줘도 커밋할 때 500이 난다. 원인과 고치는 세 가지 방법."
---

트랜잭션 안에서 다른 `@Transactional` 메서드가 던진 예외를 잡아 대체값을 돌려줬다. 코드만 보면 화면은 정상이어야 했다. 그런데 상세 조회가 통째로 500이었다.

## 무슨 일이 있었나

CI/CD 플랫폼에서 겪은 일을 구조만 남겨 다시 썼다. 배포 상세를 조회하는 메서드는 참조하는 빌드의 이미지 주소를 함께 보여 준다. 빌드가 삭제된 경우를 대비해 예외를 잡고 대체값을 넣어 두었다.

```java
@Service
class DeploymentService {

    @Transactional(readOnly = true)
    public DeploymentDetail getDetail(Long id) {
        Deployment deployment = deployments.findById(id)
            .orElseThrow(() -> new NotFoundException("deployment " + id));
        String image;
        try {
            image = buildService.getImage(deployment.getBuildId());
        } catch (NotFoundException e) {
            image = "(삭제된 빌드)";       // 잡았으니 괜찮아 보인다
        }
        return DeploymentDetail.of(deployment, image);
    }
}

@Service
class BuildService {

    @Transactional(readOnly = true)
    public String getImage(Long buildId) {
        Build build = builds.findById(buildId)
            .orElseThrow(() -> new NotFoundException("build " + buildId));
        return build.getImage();
    }
}
```

`NotFoundException`은 `RuntimeException`이다. 빌드가 삭제된 배포를 열면 응답은 이렇게 끝난다.

```text
org.springframework.transaction.UnexpectedRollbackException:
Transaction silently rolled back because it has been marked as rollback-only
```

JPA(`JpaTransactionManager`) 기준의 메시지다. JDBC나 MyBatis에서 쓰는 `DataSourceTransactionManager`에서는 `silently`가 빠진 메시지가 나온다.

## 왜 그런가

`getImage`는 바깥의 `getDetail` 트랜잭션에 참여한다. 롤백 대상 예외가 `getImage`의 트랜잭션 프록시를 빠져나가는 순간, Spring은 기본 설정에서 참여 중인 트랜잭션 전체를 rollback-only로 표시한다. 호출한 쪽이 예외를 잡아 정상 흐름으로 돌아가도 그 표시는 남는다. 바깥 메서드가 끝나 커밋하려 할 때 `UnexpectedRollbackException`이 나고, 그것이 500이 된다. 읽기 전용 조회여도 같다.

`try/catch`는 호출 스택의 예외를 처리할 뿐이고 트랜잭션 상태를 되돌리지 않는다. 트랜잭션 경계를 넘은 예외는 이미 "이 작업은 실패했다"는 기록을 남겼다.

이런 코드는 참조 대상이 지워지는 일이 드물 때는 드러나지 않다가, 삭제가 잦아지면 한꺼번에 나타난다.

## 판정 기준

트랜잭션 안에서 다른 서비스 호출을 `try/catch`로 감싼 코드를 보면 세 가지를 묻는다.

- 잡는 예외가 롤백 대상인가. 기본값은 `RuntimeException`과 `Error`다.
- 그 예외가 트랜잭션 프록시 경계를 넘어오는가.
- 안쪽이 바깥과 같은 트랜잭션에 참여하는가. 기본 전파인 `REQUIRED`라면 그렇다. 직접 호출한 메서드뿐 아니라 호출 체인 전체에서 본다.

셋 다 그렇다면 그 `catch`로는 500을 막지 못한다.

## 고치는 세 가지 방법

**1. 예상된 "없음"은 예외로 만들지 않는다.** 가장 먼저 고를 방법이다. 예외 경로가 없어지면 잡을 것도 없어서 호출부의 `try/catch`까지 지울 수 있다.

```java
@Transactional(readOnly = true)
public Optional<String> findImage(Long buildId) {
    return builds.findById(buildId).map(Build::getImage);
}
```

```java
String image = buildService.findImage(deployment.getBuildId())
    .orElse("(삭제된 빌드)");
```

**2. 그래도 예외가 필요하면 롤백 규칙에서 뺀다.**

```java
@Transactional(readOnly = true, noRollbackFor = NotFoundException.class)
public String getImage(Long buildId) { ... }
```

읽기 전용 메서드라서 가능한 선택이다. 쓰기 메서드에 같은 처방을 쓰면 예외가 나도 그때까지의 변경이 커밋된다.

**3. 바깥 메서드의 트랜잭션을 없앤다.** 여러 조회를 조합만 하는 메서드라면 트랜잭션이 필요 없는 경우가 많다. 다만 지연 로딩에 기대는 코드가 없는지, 클래스나 상위 호출자에 트랜잭션이 걸려 있지 않은지 먼저 확인해야 한다.

`REQUIRES_NEW`로 안쪽을 분리해도 증상은 사라진다. 다만 조회 하나에 커넥션을 두 개 쓰게 되므로 이런 조회에는 맞지 않는다.

## 테스트가 잡지 못한 이유

Mockito 단위 테스트에는 트랜잭션 프록시가 없다. 그래서 이 결함은 단위 테스트를 그대로 통과한다.

프록시가 붙는 통합 테스트로 삭제된 참조를 가진 상세 조회를 직접 호출하면 재현된다. 이때 테스트에 `@Transactional`이 걸려 있으면 안 된다. `@DataJpaTest`에도 기본으로 걸려 있다. 서비스의 트랜잭션이 테스트 트랜잭션에 참여해 버려서 커밋이 시도되지 않고, 예외도 나지 않는다.

1번처럼 고쳤다면 `findImage`가 빈 값을 돌려주는지와 상세 조회가 대체값으로 응답하는지를 단언한다.

예외를 잡았다는 사실과 트랜잭션이 무사하다는 사실은 별개다. 트랜잭션 안의 `catch`를 볼 때마다 그 예외가 어느 경계를 넘어왔는지부터 본다.
