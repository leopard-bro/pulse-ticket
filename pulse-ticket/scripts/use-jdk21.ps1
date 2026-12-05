# Switches JAVA_HOME and PATH to the locally installed JDK 21 LTS for this PowerShell session.
$jdk21 = "C:\Program Files\Java\jdk-21.0.12.1"
if (-not (Test-Path "$jdk21\bin\java.exe")) {
    Write-Error "JDK 21 not found at $jdk21. Please update scripts/use-jdk21.ps1 with your JDK 21 path."
    exit 1
}

$env:JAVA_HOME = $jdk21
$env:PATH = "$jdk21\bin;$env:PATH"
Write-Host "Switched JAVA_HOME to $env:JAVA_HOME" -ForegroundColor Green
java -version
mvn -version
