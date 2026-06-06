"""Pydantic DTOs for LLM structured output."""

from __future__ import annotations

from pydantic import BaseModel, Field


class ExtractedDeal(BaseModel):
    productNameBn: str
    productNameEn: str | None = None
    brand: str | None = None
    price: float
    originalPrice: float | None = None
    shopName: str | None = None
    description: str | None = None
    imageUrl: str | None = None
    unit: str = "পিস"
    packSize: float | None = None
    packUnit: str | None = None
    isGrocery: bool = False
    pageType: str | None = None
    categoryMatch: bool = True
    dealScore: int = Field(ge=0, le=10, default=7)


class ValidationVerdict(BaseModel):
    quality_passed: bool
    feedback: str = ""


class CategoryPick(BaseModel):
    node_key: str
    name_en: str
    confidence: float = Field(ge=0, le=1, default=0.75)
