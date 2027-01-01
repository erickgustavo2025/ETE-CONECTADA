# A configuração vai dentro das imagens: o Dokploy limpa a pasta do repositório
# a cada deploy, e um arquivo montado dela se perderia.
FROM prom/prometheus:v3.17.0@sha256:a6f2ddb4d32d78318cb4b13444db5bc15121785be19b74599ae1067a9a20761c AS prometheus
COPY prometheus/prometheus.yml prometheus/alertas.yml /etc/prometheus/
COPY prometheus/alvos /etc/prometheus/alvos
USER nobody

FROM prom/blackbox-exporter:v0.30.0@sha256:a4b19cef2800d1ab47dd77f7feb9cd9295d45419b0354339f45c912358b5286e AS sonda
COPY blackbox/blackbox.yml /etc/blackbox_exporter/config.yml
USER nobody

FROM grafana/grafana:13.4.1@sha256:5733544633c2af3000acf7cb689848aaa9a87f8562d15e3f27b3f0f1341263a7 AS grafana
COPY grafana/provisioning /etc/grafana/provisioning
COPY grafana/paineis /etc/grafana/paineis
USER grafana
