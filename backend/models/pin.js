// 1. Mongoose import karo
const mongoose = require('mongoose');

// 2. Pin ka schema banao
const pinSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
        },
        description: {
            type: String,
            default: '',
        },
        edited: {
            type: Boolean,
            default: false,
        },
        editedAt: {
            type: Date,
        },
        imageUrl: {
            type: String,
            required: true,
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        likes: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User',
            },
        ],
        comments: [
            {
                user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
                text: { type: String, required: true },
                createdAt: { type: Date, default: Date.now },
            },
        ],
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

pinSchema.virtual('likeCount').get(function () {
    return this.likes?.length ?? 0;
});

// 3. Model ko export karo
module.exports = mongoose.model('Pin', pinSchema);