FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline
COPY src src
RUN ./mvnw -B -q -DskipTests package && cp target/*.jar /app.jar

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 opd
WORKDIR /app
COPY --from=build /app.jar app.jar
USER opd
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD ["sh","-c","wget -qO- http://localhost:8080/actuator/health >/dev/null 2>&1 || exit 1"]
ENTRYPOINT ["java","-jar","/app/app.jar"]
