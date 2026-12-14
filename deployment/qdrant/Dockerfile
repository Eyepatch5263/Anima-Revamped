
FROM 201971881519.dkr.ecr.ap-south-1.amazonaws.com/anime-qdrant:latest

USER root

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       awscli curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY qdrant-startup.sh /qdrant/qdrant-startup.sh

RUN chmod +x /qdrant/qdrant-startup.sh

WORKDIR /qdrant

CMD ["/qdrant/qdrant-startup.sh"]
