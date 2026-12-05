# Stage 1: Build Spring Boot executable JAR on JDK 21
FROM maven:3.9.9-eclipse-temurin-21 AS builder
WORKDIR /build
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src ./src
RUN mvn -B clean package -DskipTests

# Stage 2: Minimal JRE 21 runtime image
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S pulseticket && adduser -S pulseticket -G pulseticket
COPY --from=builder /build/target/pulse-ticket-backend-*.jar /app/app.jar
RUN chown -R pulseticket:pulseticket /app
USER pulseticket

EXPOSE 8080
ENV JAVA_OPTS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0 -Duser.timezone=Asia/Shanghai"
HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health | grep -q '"status":"UP"' || exit 1

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar /app/app.jar"]
