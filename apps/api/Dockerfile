FROM eclipse-temurin:21-jdk AS build
WORKDIR /source
COPY gradle/ gradle/
COPY gradlew settings.gradle build.gradle ./
COPY src/main/ src/main/
RUN sh gradlew --no-daemon --max-workers=2 bootJar

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /source/build/libs/ripple-api-*.jar /app/ripple.jar
ENV SPRING_PROFILES_ACTIVE=hosted SERVER_ADDRESS=0.0.0.0
USER 10001
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=50", "-XX:ActiveProcessorCount=2", "-jar", "/app/ripple.jar"]
