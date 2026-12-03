FROM apache/spark:3.5.3-python3

USER root
WORKDIR /app

COPY pyproject.toml ./
COPY src ./src

# Spark image already bundles pyspark; install only pyyaml and delta-spark Python wrapper
RUN pip install --no-cache-dir pyyaml && \
    pip install --no-cache-dir --no-deps delta-spark==3.2.1

ENV PYTHONPATH=/app/src
USER spark

CMD ["/opt/spark/bin/spark-submit", "--packages", "io.delta:delta-spark_2.12:3.2.1,org.apache.spark:spark-sql-kafka-0-10_2.12:3.5.3,org.apache.hadoop:hadoop-aws:3.3.4", "src/tellico_data/jobs/bronze_kafka_ingest.py"]
