"""Adapter 抽象基类：一种协议一个实现。"""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Iterator, Optional

from ..types import ChatResponse, Message, StreamChunk, Tool


class Adapter(ABC):
    """协议适配器基类。"""

    @abstractmethod
    def chat(
        self,
        messages: list[Message],
        *,
        tools: Optional[list[Tool]] = None,
        response_format: Optional[dict] = None,
        **kwargs,
    ) -> ChatResponse: ...

    @abstractmethod
    def stream(
        self,
        messages: list[Message],
        *,
        tools: Optional[list[Tool]] = None,
        **kwargs,
    ) -> Iterator[StreamChunk]: ...
