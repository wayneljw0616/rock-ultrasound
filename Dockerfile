FROM python:3.12-slim
WORKDIR /task
ENV PYTHONDONTWRITEBYTECODE=1
COPY solution.py verify.py test_task.py sample.json expected.json ./
USER 65534:65534
CMD ["python", "-m", "unittest", "-v", "test_task"]
