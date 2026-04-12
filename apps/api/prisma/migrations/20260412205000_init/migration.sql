-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "public"."AppointmentStatus" AS ENUM ('CONFIRMED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."BookingRequestMode" AS ENUM ('SELECTED_PROFESSIONAL', 'FIRST_AVAILABLE');

-- CreateEnum
CREATE TYPE "public"."BookingRequestStatus" AS ENUM ('OPEN', 'ASSIGNED', 'UNFULFILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."BotSessionStep" AS ENUM ('ASK_NAME', 'ASK_SERVICE', 'ASK_START', 'ASK_PROFESSIONAL', 'ASK_CONFIRMATION', 'DONE');

-- CreateEnum
CREATE TYPE "public"."DispatchOfferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "public"."MessageChannel" AS ENUM ('WHATSAPP', 'PRO_APP', 'SYSTEM');

-- CreateEnum
CREATE TYPE "public"."MessageSenderType" AS ENUM ('CUSTOMER', 'PROFESSIONAL', 'SYSTEM');

-- CreateEnum
CREATE TYPE "public"."NotificationKind" AS ENUM ('APPOINTMENT_CONFIRMED', 'BOOKING_UNFULFILLED', 'APPOINTMENT_CANCELLED', 'APPOINTMENT_RESCHEDULED', 'APPOINTMENT_COMPLETED');

-- CreateEnum
CREATE TYPE "public"."NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."ProfessionalStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "public"."Appointment" (
    "id" TEXT NOT NULL,
    "bookingRequestId" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "serviceCode" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "status" "public"."AppointmentStatus" NOT NULL DEFAULT 'CONFIRMED',
    "fixedPriceCents" INTEGER NOT NULL,
    "locationAddress" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AvailabilityRule" (
    "id" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMinutes" INTEGER NOT NULL,
    "endMinutes" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "AvailabilityRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."BookingRequest" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "requestedServiceCode" TEXT NOT NULL,
    "requestedStartAt" TIMESTAMP(3) NOT NULL,
    "requestedEndAt" TIMESTAMP(3) NOT NULL,
    "requestMode" "public"."BookingRequestMode" NOT NULL,
    "status" "public"."BookingRequestStatus" NOT NULL DEFAULT 'OPEN',
    "preferredProfessionalId" TEXT,
    "assignedProfessionalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookingRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."BotSession" (
    "phone" TEXT NOT NULL,
    "step" "public"."BotSessionStep" NOT NULL,
    "customerName" TEXT,
    "serviceCode" TEXT,
    "serviceName" TEXT,
    "startAtIso" TEXT,
    "availableProfessionalsJson" TEXT,
    "selectedProfessionalId" TEXT,
    "requestMode" "public"."BookingRequestMode",
    "bookingRequestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotSession_pkey" PRIMARY KEY ("phone")
);

-- CreateTable
CREATE TABLE "public"."Conversation" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "isOpen" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Customer" (
    "id" TEXT NOT NULL,
    "whatsappNumber" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DispatchOffer" (
    "id" TEXT NOT NULL,
    "bookingRequestId" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "status" "public"."DispatchOfferStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DispatchOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderType" "public"."MessageSenderType" NOT NULL,
    "senderName" TEXT NOT NULL,
    "channel" "public"."MessageChannel" NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Notification" (
    "id" TEXT NOT NULL,
    "whatsappNumber" TEXT NOT NULL,
    "customerId" TEXT,
    "bookingRequestId" TEXT,
    "appointmentId" TEXT,
    "kind" "public"."NotificationKind" NOT NULL,
    "status" "public"."NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAttemptAt" TIMESTAMP(3),
    "lastHttpStatus" INTEGER,
    "providerMessageId" TEXT,
    "body" TEXT NOT NULL,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Professional" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "status" "public"."ProfessionalStatus" NOT NULL DEFAULT 'ACTIVE',
    "salonName" TEXT NOT NULL,
    "locationAddress" TEXT NOT NULL,
    "acceptsNewRequests" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Professional_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProfessionalService" (
    "id" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "serviceCode" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ProfessionalService_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Review" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ServiceDefinition" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "fixedPriceCents" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ServiceDefinition_pkey" PRIMARY KEY ("code")
);

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_bookingRequestId_key" ON "public"."Appointment"("bookingRequestId" ASC);

-- CreateIndex
CREATE INDEX "Appointment_customerId_startAt_idx" ON "public"."Appointment"("customerId" ASC, "startAt" ASC);

-- CreateIndex
CREATE INDEX "Appointment_professionalId_startAt_endAt_idx" ON "public"."Appointment"("professionalId" ASC, "startAt" ASC, "endAt" ASC);

-- CreateIndex
CREATE INDEX "AvailabilityRule_professionalId_weekday_idx" ON "public"."AvailabilityRule"("professionalId" ASC, "weekday" ASC);

-- CreateIndex
CREATE INDEX "BookingRequest_status_idx" ON "public"."BookingRequest"("status" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_appointmentId_key" ON "public"."Conversation"("appointmentId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Customer_whatsappNumber_key" ON "public"."Customer"("whatsappNumber" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "DispatchOffer_bookingRequestId_professionalId_key" ON "public"."DispatchOffer"("bookingRequestId" ASC, "professionalId" ASC);

-- CreateIndex
CREATE INDEX "DispatchOffer_professionalId_status_idx" ON "public"."DispatchOffer"("professionalId" ASC, "status" ASC);

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_idx" ON "public"."Message"("conversationId" ASC, "createdAt" ASC);

-- CreateIndex
CREATE INDEX "Notification_status_createdAt_idx" ON "public"."Notification"("status" ASC, "createdAt" ASC);

-- CreateIndex
CREATE INDEX "Notification_whatsappNumber_createdAt_idx" ON "public"."Notification"("whatsappNumber" ASC, "createdAt" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Professional_email_key" ON "public"."Professional"("email" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "ProfessionalService_professionalId_serviceCode_key" ON "public"."ProfessionalService"("professionalId" ASC, "serviceCode" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "Review_appointmentId_key" ON "public"."Review"("appointmentId" ASC);

-- AddForeignKey
ALTER TABLE "public"."Appointment" ADD CONSTRAINT "Appointment_bookingRequestId_fkey" FOREIGN KEY ("bookingRequestId") REFERENCES "public"."BookingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Appointment" ADD CONSTRAINT "Appointment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Appointment" ADD CONSTRAINT "Appointment_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "public"."Professional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Appointment" ADD CONSTRAINT "Appointment_serviceCode_fkey" FOREIGN KEY ("serviceCode") REFERENCES "public"."ServiceDefinition"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AvailabilityRule" ADD CONSTRAINT "AvailabilityRule_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "public"."Professional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BookingRequest" ADD CONSTRAINT "BookingRequest_assignedProfessionalId_fkey" FOREIGN KEY ("assignedProfessionalId") REFERENCES "public"."Professional"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BookingRequest" ADD CONSTRAINT "BookingRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BookingRequest" ADD CONSTRAINT "BookingRequest_preferredProfessionalId_fkey" FOREIGN KEY ("preferredProfessionalId") REFERENCES "public"."Professional"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BookingRequest" ADD CONSTRAINT "BookingRequest_requestedServiceCode_fkey" FOREIGN KEY ("requestedServiceCode") REFERENCES "public"."ServiceDefinition"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Conversation" ADD CONSTRAINT "Conversation_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "public"."Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DispatchOffer" ADD CONSTRAINT "DispatchOffer_bookingRequestId_fkey" FOREIGN KEY ("bookingRequestId") REFERENCES "public"."BookingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DispatchOffer" ADD CONSTRAINT "DispatchOffer_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "public"."Professional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Notification" ADD CONSTRAINT "Notification_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "public"."Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Notification" ADD CONSTRAINT "Notification_bookingRequestId_fkey" FOREIGN KEY ("bookingRequestId") REFERENCES "public"."BookingRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Notification" ADD CONSTRAINT "Notification_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProfessionalService" ADD CONSTRAINT "ProfessionalService_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "public"."Professional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProfessionalService" ADD CONSTRAINT "ProfessionalService_serviceCode_fkey" FOREIGN KEY ("serviceCode") REFERENCES "public"."ServiceDefinition"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Review" ADD CONSTRAINT "Review_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "public"."Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
